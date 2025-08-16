from flask import Flask, request, jsonify, send_from_directory, send_file
from flask_cors import CORS
from langchain_ollama.llms import OllamaLLM
from langchain_core.prompts import ChatPromptTemplate
from langchain.chains import LLMChain
from langchain.memory import ConversationBufferMemory
from vector import retriever
from collections import defaultdict
import re
import os
import json
import uuid
import socket

app = Flask(__name__)
CORS(app)

# ====== Config ======
CHAT_HISTORY_ROOT = "chat_history"
os.makedirs(CHAT_HISTORY_ROOT, exist_ok=True)  # Ensure base folder exists

# ====== Helper functions ======
def get_local_ip():
    """Get the local IP address of this machine"""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except:
        return "127.0.0.1"

def sanitize_filename(text, max_length=50):
    text = text.lower()
    text = re.sub(r'[^a-z0-9\s-]', '', text)
    text = re.sub(r'\s+', '_', text.strip())
    return text[:max_length].rstrip('_') or "chat"

def get_user_folder(user_id):
    user_folder = os.path.join(CHAT_HISTORY_ROOT, sanitize_filename(user_id))
    os.makedirs(user_folder, exist_ok=True)
    return user_folder

def get_meta_file(user_id):
    return os.path.join(get_user_folder(user_id), "sessions.json")

def load_sessions(user_id):
    meta_file = get_meta_file(user_id)
    if os.path.exists(meta_file):
        with open(meta_file, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"sessions": []}

def save_sessions(user_id, data):
    meta_file = get_meta_file(user_id)
    with open(meta_file, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

def get_new_chat_filename(user_id, prompt, max_length=50):
    user_folder = get_user_folder(user_id)
    filename = sanitize_filename(prompt, max_length)
    base_path = os.path.join(user_folder, filename)
    counter = 1
    while os.path.exists(base_path + ".txt"):
        filename = f"{filename}_{counter}"
        base_path = os.path.join(user_folder, filename)
        counter += 1
    return base_path + ".txt"

def save_chat_turn(user_question, assistant_response, filename):
    with open(filename, "a", encoding="utf-8") as f:
        f.write(f"User: {user_question}\n")
        f.write(f"Assistant: {assistant_response}\n")
        f.write("-" * 40 + "\n")

def load_chat_to_memory(filename, memory):
    if not os.path.exists(filename):
        return
    with open(filename, "r", encoding="utf-8") as f:
        content = f.read().strip()
    turns = content.split("-" * 40)
    for turn in turns:
        turn = turn.strip()
        if not turn:
            continue
        user_match = re.search(r"User:\s*(.*)", turn)
        assistant_match = re.search(r"Assistant:\s*(.*)", turn)
        if user_match and assistant_match:
            memory.chat_memory.add_user_message(user_match.group(1).strip())
            memory.chat_memory.add_ai_message(assistant_match.group(1).strip())

# ====== LangChain setup ======
model = OllamaLLM(model="llama3.2")

template = """
You are a teaching assistant that will be used to explain concepts in an easy to understand and factual manner.
Be precise in your answers and do not hallucinate any information.
If you are not sure what the user wants then ask them to be more precise with their question.

Here are some relevant textbooks: {textbooks}

{history}
User: {question}
Assistant:
"""

prompt = ChatPromptTemplate.from_template(template)

user_memories = defaultdict(lambda: ConversationBufferMemory(
    memory_key="history",
    input_key="question",
    return_messages=True
))

chat_files = {}

# ====== Static file serving ======
@app.route('/')
def serve_index():
    """Serve the main HTML file"""
    try:
        return send_file('index.html')
    except FileNotFoundError:
        return f"index.html not found. Current working directory: {os.getcwd()}", 404

@app.route("/delete_chat", methods=["POST"])
def delete_chat():
    data = request.get_json()
    user_id = data.get("user_id")
    session_id = data.get("session_id")

    if not all([user_id, session_id]):
        return jsonify({"error": "user_id and session_id are required"}), 400

    user_folder = get_user_folder(user_id)
    sessions = load_sessions(user_id)
    session = next((s for s in sessions["sessions"] if s["session_id"] == session_id), None)
    
    if not session:
        return jsonify({"error": "Session not found"}), 404

    chat_path = os.path.join(user_folder, session["filename"])
    if os.path.exists(chat_path):
        os.remove(chat_path)

    sessions["sessions"] = [s for s in sessions["sessions"] if s["session_id"] != session_id]
    save_sessions(user_id, sessions)

    return jsonify({"message": "Chat deleted successfully"})


@app.route('/<path:filename>')
def serve_static_files(filename):
    """Serve static files (CSS, JS, images)"""
    try:
        if filename in ['styles.css', 'script.js'] or filename.endswith(('.png', '.jpg', '.jpeg', '.gif', '.ico')):
            return send_file(filename)
        return "File not found", 404
    except FileNotFoundError:
        return f"File {filename} not found. Current working directory: {os.getcwd()}", 404

# ====== API Endpoints ======
@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json()
    user_id = data.get("user_id", "default_user")
    session_id = data.get("session_id")
    question = data.get("question", "")

    if not question.strip():
        return jsonify({"error": "Question cannot be empty"}), 400

    user_folder = get_user_folder(user_id)
    sessions = load_sessions(user_id)

    if not session_id:
        session_id = str(uuid.uuid4())
        chat_path = get_new_chat_filename(user_id, question)
        chat_files[session_id] = chat_path
        sessions["sessions"].append({
            "session_id": session_id,
            "filename": os.path.basename(chat_path)
        })
        save_sessions(user_id, sessions)
    else:
        session = next((s for s in sessions["sessions"] if s["session_id"] == session_id), None)
        if not session:
            return jsonify({"error": "Invalid session_id"}), 404
        chat_path = os.path.join(user_folder, session["filename"])
        chat_files[session_id] = chat_path

    memory = user_memories[session_id]
    if len(memory.chat_memory.messages) == 0 and os.path.exists(chat_path):
        load_chat_to_memory(chat_path, memory)

    chain = LLMChain(llm=model, prompt=prompt, memory=memory)

    docs = retriever.invoke(question)
    textbooks = "\n\n".join([doc.page_content for doc in docs])

    result = chain.invoke({"textbooks": textbooks, "question": question})
    response_text = result["text"]

    save_chat_turn(question, response_text, chat_path)

    return jsonify({
        "user_id": user_id,
        "session_id": session_id,
        "response": response_text
    })

@app.route("/list_sessions", methods=["GET"])
def list_sessions():
    user_id = request.args.get("user_id", "default_user")
    sessions = load_sessions(user_id)
    return jsonify(sessions)

@app.route("/rename_chat", methods=["POST"])
def rename_chat():
    data = request.get_json()
    user_id = data.get("user_id")
    session_id = data.get("session_id")
    new_name = data.get("new_name")

    if not all([user_id, session_id, new_name]):
        return jsonify({"error": "user_id, session_id, and new_name are required"}), 400

    user_folder = get_user_folder(user_id)
    sessions = load_sessions(user_id)

    session = next((s for s in sessions["sessions"] if s["session_id"] == session_id), None)
    if not session:
        return jsonify({"error": "Session not found"}), 404

    old_path = os.path.join(user_folder, session["filename"])
    new_filename = sanitize_filename(new_name) + ".txt"
    new_path = os.path.join(user_folder, new_filename)

    if os.path.exists(new_path):
        return jsonify({"error": "A chat with that name already exists"}), 400

    os.rename(old_path, new_path)

    session["filename"] = new_filename
    save_sessions(user_id, sessions)

    return jsonify({"message": "Chat renamed successfully", "new_filename": new_filename})

# ====== Fixed endpoint to load full chat history ======
@app.route("/load_session_history", methods=["GET"])
def load_session_history():
    user_id = request.args.get("user_id")
    session_id = request.args.get("session_id")

    if not user_id or not session_id:
        return jsonify({"error": "Missing user_id or session_id"}), 400

    user_folder = get_user_folder(user_id)
    sessions = load_sessions(user_id)
    
    session = next((s for s in sessions["sessions"] if s["session_id"] == session_id), None)
    if not session:
        return jsonify({"error": "Session not found"}), 404

    chat_path = os.path.join(user_folder, session["filename"])

    if not os.path.exists(chat_path):
        return jsonify({"history": []})

    history = []
    with open(chat_path, "r", encoding="utf-8") as f:
        content = f.read().strip()

    # Split by the separator line
    raw_turns = content.split("-" * 40)
    
    for turn in raw_turns:
        turn = turn.strip()
        if not turn:
            continue
        
        # Split the turn into lines
        lines = turn.split('\n')
        user_text = ""
        assistant_text = ""
        current_section = None
        
        for line in lines:
            if line.startswith("User: "):
                current_section = "user"
                user_text = line[6:].strip()  # Remove "User: "
            elif line.startswith("Assistant: "):
                current_section = "assistant"
                assistant_text = line[11:].strip()  # Remove "Assistant: "
            elif current_section == "user":
                user_text += "\n" + line
            elif current_section == "assistant":
                assistant_text += "\n" + line
        
        if user_text and assistant_text:
            history.append({
                "user": user_text.strip(),
                "assistant": assistant_text.strip()
            })

    return jsonify({"history": history})

# ====== Keep the old endpoint for backward compatibility ======
@app.route("/load_chat", methods=["GET"])
def load_chat():
    user_id = request.args.get("user_id")
    filename = request.args.get("filename")

    if not user_id or not filename:
        return jsonify({"error": "Missing user_id or filename"}), 400

    user_folder = get_user_folder(user_id)
    chat_path = os.path.join(user_folder, filename)

    if not os.path.exists(chat_path):
        return jsonify({"turns": []})

    turns = []
    with open(chat_path, "r", encoding="utf-8") as f:
        content = f.read().strip()

    raw_turns = content.split("-" * 40)
    for turn in raw_turns:
        turn = turn.strip()
        if not turn:
            continue
        user_match = re.search(r"User:\s*(.*)", turn)
        assistant_match = re.search(r"Assistant:\s*(.*)", turn)
        if user_match and assistant_match:
            turns.append({
                "user": user_match.group(1).strip(),
                "assistant": assistant_match.group(1).strip()
            })

    return jsonify({"turns": turns})

# ====== Run Flask ======
if __name__ == "__main__":
    local_ip = get_local_ip()
    print(f"\n{'='*50}")
    print(f"🚀 Chatbot Server Starting...")
    print(f"{'='*50}")
    print(f"🏠 Local access: http://localhost:5000")
    print(f"🌐 Network access: http://{local_ip}:5000")
    print(f"{'='*50}")
    print(f"💡 Frontend will be served directly from Flask")
    print(f"   Access your chat interface at: http://{local_ip}:5000")
    print(f"{'='*50}\n")
    
    app.run(host='0.0.0.0', port=5000, debug=True, use_reloader=False)