from flask import Flask, request, jsonify
from flask_cors import CORS
from langchain_ollama.llms import OllamaLLM
from langchain_core.prompts import ChatPromptTemplate
from langchain.chains import LLMChain
from langchain.memory import ConversationBufferMemory
from vector import retriever
from collections import defaultdict
import re
import os

app = Flask(__name__)
CORS(app)

# ====== Config ======
CHAT_HISTORY_ROOT = "chat_history"
os.makedirs(CHAT_HISTORY_ROOT, exist_ok=True)  # Ensure base folder exists

# ====== Helper functions ======
def sanitize_filename(text, max_length=50):
    """Clean text so it can be safely used as a filename."""
    text = text.lower()
    text = re.sub(r'[^a-z0-9\s-]', '', text)
    text = re.sub(r'\s+', '_', text.strip())
    return text[:max_length].rstrip('_') or "chat"

def get_filename_from_prompt(user_id, prompt, max_length=50):
    """Generate unique chat filename inside the user's history folder."""
    user_folder = os.path.join(CHAT_HISTORY_ROOT, sanitize_filename(user_id))
    os.makedirs(user_folder, exist_ok=True)

    filename = sanitize_filename(prompt, max_length)
    base_path = os.path.join(user_folder, filename)
    counter = 1
    while os.path.exists(base_path + ".txt"):
        filename = f"{filename}_{counter}"
        base_path = os.path.join(user_folder, filename)
        counter += 1
    return base_path + ".txt"

def save_chat_turn(user_question, assistant_response, filename):
    """Append a chat turn to the file."""
    with open(filename, "a", encoding="utf-8") as f:
        f.write(f"User: {user_question}\n")
        f.write(f"Assistant: {assistant_response}\n")
        f.write("-" * 40 + "\n")

def load_chat_to_memory(filename, memory):
    """Reads a saved chat file and loads it into ConversationBufferMemory."""
    if not os.path.exists(filename):
        return
    with open(filename, "r", encoding="utf-8") as f:
        content = f.read().strip()

    # Each turn is separated by lines of ----
    turns = content.split("-" * 40)
    for turn in turns:
        turn = turn.strip()
        if not turn:
            continue
        user_match = re.search(r"User:\s*(.*)", turn)
        assistant_match = re.search(r"Assistant:\s*(.*)", turn)
        if user_match and assistant_match:
            user_msg = user_match.group(1).strip()
            assistant_msg = assistant_match.group(1).strip()
            memory.chat_memory.add_user_message(user_msg)
            memory.chat_memory.add_ai_message(assistant_msg)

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

# One memory object per user+session
user_memories = defaultdict(lambda: ConversationBufferMemory(
    memory_key="history",
    input_key="question",
    return_messages=True
))

# Store chat filenames per session
chat_files = {}

# ====== API Endpoint ======
@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json()
    user_id = data.get("user_id", "default_user")  # NEW parameter for user
    session_id = data.get("session_id", "default_session")
    question = data.get("question", "")

    if not question.strip():
        return jsonify({"error": "Question cannot be empty"}), 400

    # Unique session key based on both user and session
    session_key = f"{user_id}_{session_id}"

    # Create filename if first message in session
    if session_key not in chat_files:
        chat_path = get_filename_from_prompt(user_id, question)
        chat_files[session_key] = chat_path
    else:
        chat_path = chat_files[session_key]

    # If memory is empty but file exists, load it
    memory = user_memories[session_key]
    if len(memory.chat_memory.messages) == 0 and os.path.exists(chat_path):
        load_chat_to_memory(chat_path, memory)

    # Build LLM chain
    chain = LLMChain(llm=model, prompt=prompt, memory=memory)

    # Retrieve relevant docs
    docs = retriever.invoke(question)
    textbooks = "\n\n".join([doc.page_content for doc in docs])

    # Get response from the chain
    result = chain.invoke({"textbooks": textbooks, "question": question})
    response_text = result["text"]

    # Save conversation turn to file
    save_chat_turn(question, response_text, chat_path)

    return jsonify({
        "user_id": user_id,
        "session_id": session_id,
        "response": response_text
    })

@app.route("/list_sessions", methods=["GET"])
def list_sessions():
    user_id = request.args.get("user_id", "default_user")
    user_folder = os.path.join(CHAT_HISTORY_ROOT, sanitize_filename(user_id))
    if not os.path.exists(user_folder):
        return jsonify({"sessions": []})  # No chats for user

    files = [f for f in os.listdir(user_folder) if f.endswith(".txt")]
    # Remove .txt extension to get session names (based on filenames)
    sessions = [os.path.splitext(f)[0] for f in files]
    return jsonify({"sessions": sessions})

# ====== Run Flask without auto-reloader to avoid WinError 10038 ======
if __name__ == "__main__":
    app.run(port=5000, debug=True, use_reloader=False)
