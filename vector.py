# vector.py
import os
from langchain_ollama import OllamaEmbeddings
from langchain_chroma import Chroma
from langchain_core.documents import Document
from langchain_community.document_loaders import CSVLoader, PyPDFLoader, Docx2txtLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter

# Config
DATA_FOLDER = "./docs"  # put PDF, DOCX, CSV here
DB_LOCATION = "./chrome_langchain_db"

# Embedding model
embeddings = OllamaEmbeddings(model="mxbai-embed-large")

# Load documents
def load_all_documents():
    docs = []
    for file in os.listdir(DATA_FOLDER):
        path = os.path.join(DATA_FOLDER, file)
        if file.lower().endswith(".csv"):
            loader = CSVLoader(file_path=path)
        elif file.lower().endswith(".pdf"):
            loader = PyPDFLoader(file_path=path)
        elif file.lower().endswith(".docx"):
            loader = Docx2txtLoader(file_path=path)
        else:
            print(f"Skipping unsupported file: {file}")
            continue

        try:
            file_docs = loader.load()
            docs.extend(file_docs)
        except Exception as e:
            print(f"Error loading {file}: {e}")
    
    return docs

# Split text into chunks for better embedding performance
def split_documents(documents):
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,  # characters
        chunk_overlap=200
    )
    return splitter.split_documents(documents)

# Create or load the vector store
def get_vector_store():
    add_document = not os.path.exists(DB_LOCATION)

    vector_store = Chroma(
        collection_name="reference_materials",
        persist_directory=DB_LOCATION,
        embedding_function=embeddings
    )

    if add_document:
        print("No DB found — loading and embedding documents...")
        raw_docs = load_all_documents()
        chunked_docs = split_documents(raw_docs)
        vector_store.add_documents(chunked_docs)
        print(f"Added {len(chunked_docs)} chunks to the vector store.")
    else:
        print("Loading existing vector DB.")

    return vector_store

# Create retriever
vector_store = get_vector_store()
retriever = vector_store.as_retriever(search_kwargs={"k": 5})
