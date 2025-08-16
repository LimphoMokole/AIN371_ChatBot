document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.querySelector('.chat-input');
    const sendButton = document.querySelector('.send-btn');
    const chatWindow = document.querySelector('.chat-window');
    const sidebar = document.querySelector('.sidebar-chat');
    const API_BASE = 'http://127.0.0.1:5000';
    const USER_ID = 'test_user';
    let SESSION_ID = null;

    // Theme functionality
    const themeToggleBtn = document.querySelector('.theme-toggle-btn');
    const themeDropdown = document.querySelector('.theme-dropdown');
    const lightModeBtn = document.querySelector('.light-mode-btn');
    const darkModeBtn = document.querySelector('.dark-mode-btn');
    const body = document.body;

    // Scroll-to-bottom button
    const scrollToBottomBtn = document.querySelector('.scroll-to-bottom-btn');

    // Load saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') body.classList.add('dark-mode');

    themeToggleBtn.addEventListener('click', () => {
        themeDropdown.classList.toggle('active');
    });
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.theme-selection')) themeDropdown.classList.remove('active');
    });
    lightModeBtn.addEventListener('click', () => {
        body.classList.remove('dark-mode');
        localStorage.setItem('theme', 'light');
    });
    darkModeBtn.addEventListener('click', () => {
        body.classList.add('dark-mode');
        localStorage.setItem('theme', 'dark');
    });

    // Add chat bubbles
    function addChatBubble(message, isUser = true) {
        const bubbleContainer = document.createElement('div');
        const bubbleText = document.createElement('div');
        
        // Format the message properly
        const formattedMessage = formatMessage(message);
        bubbleText.innerHTML = formattedMessage;

        if (isUser) {
            bubbleContainer.classList.add('query-bubble-container');
            bubbleText.classList.add('query-bubble');
            bubbleContainer.appendChild(bubbleText);
        } else {
            bubbleContainer.classList.add('llm-response-block');
            bubbleText.classList.add('chat-bubble-responses');

            const controls = document.createElement('div');
            controls.classList.add('response-controls');

            const vocalBtn = document.createElement('button');
            vocalBtn.classList.add('vocal-reader-btn');
            vocalBtn.innerHTML = '🎙️';

            const copyBtn = document.createElement('button');
            copyBtn.classList.add('copy-text-btn');
            copyBtn.innerHTML = '📄';

            controls.appendChild(vocalBtn);
            controls.appendChild(copyBtn);
            bubbleContainer.appendChild(bubbleText);
            bubbleContainer.appendChild(controls);

            copyBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(message);
                alert('Text copied!');
            });
        }

        chatWindow.appendChild(bubbleContainer);
        chatWindow.scrollTop = chatWindow.scrollHeight;

        // Show new chat button if at least one message exists
        updateNewChatButtonVisibility();
    }

    // Format message to preserve formatting
    function formatMessage(message) {
        if (!message) return '';
        
        // Clean up the message first
        let formatted = message.trim();
        
        // Convert **bold** to <strong>
        formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        
        // Handle numbered lists more carefully
        // Split by double newlines to handle paragraphs
        let paragraphs = formatted.split(/\n\s*\n/);
        let result = [];
        
        for (let para of paragraphs) {
            para = para.trim();
            if (!para) continue;
            
            // Check if this paragraph contains numbered list items
            if (/^\d+\.\s/.test(para)) {
                // This is a numbered list
                let listItems = para.split(/\n(?=\d+\.\s)/);
                let listHTML = '<ol>';
                for (let item of listItems) {
                    item = item.trim();
                    if (item) {
                        // Remove the number and dot, keep the rest
                        let content = item.replace(/^\d+\.\s*/, '');
                        listHTML += `<li>${content}</li>`;
                    }
                }
                listHTML += '</ol>';
                result.push(listHTML);
            } else {
                // Regular paragraph - convert single newlines to <br>
                let paragraphHTML = para.replace(/\n/g, '<br>');
                result.push(`<p>${paragraphHTML}</p>`);
            }
        }
        
        return result.join('');
    }

    // Update new chat button visibility
    function updateNewChatButtonVisibility() {
        const newChatBtn = document.getElementById('start-new-chat-btn');
        if (newChatBtn) {
            newChatBtn.style.display = chatWindow.children.length > 0 ? 'block' : 'none';
        }
    }

    // Load sessions from backend
    async function loadSessions() {
        sidebar.innerHTML = '<h3 class="sidebar-header">Chats <button id="start-new-chat-btn" style="display:none">+</button></h3>';
        try {
            const res = await fetch(`${API_BASE}/list_sessions?user_id=${USER_ID}`);
            const data = await res.json();

            if (!data.sessions || data.sessions.length === 0) {
                sidebar.innerHTML += '<p>No saved chats</p>';
            } else {
                data.sessions.forEach(sess => {
                    const btn = document.createElement('button');
                    btn.textContent = sess.filename.replace('.txt', '');
                    btn.classList.add('session-btn');
                    btn.addEventListener('click', () => resumeSession(sess.session_id));

                    const renameBtn = document.createElement('button');
                    renameBtn.textContent = '✏️';
                    renameBtn.classList.add('rename-btn');
                    renameBtn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        const newName = prompt("Enter new chat name:");
                        if (newName) {
                            await renameSession(sess.session_id, newName);
                            loadSessions();
                        }
                    });

                    const wrapper = document.createElement('div');
                    wrapper.classList.add('session-entry');
                    wrapper.appendChild(btn);
                    wrapper.appendChild(renameBtn);
                    sidebar.appendChild(wrapper);
                });
            }

            // Re-add event listener to new chat button after re-render
            const newBtn = document.getElementById('start-new-chat-btn');
            if (newBtn) {
                newBtn.addEventListener('click', startNewChat);
                // Update visibility based on current chat window content
                updateNewChatButtonVisibility();
            }

        } catch (err) {
            console.error('Failed to load sessions', err);
        }
    }

    // Resume a session and load full chat history
    async function resumeSession(sessionId) {
        SESSION_ID = sessionId;
        chatWindow.innerHTML = '';

        try {
            const res = await fetch(`${API_BASE}/load_session_history?user_id=${USER_ID}&session_id=${SESSION_ID}`);
            const data = await res.json();

            if (data.history && data.history.length > 0) {
                data.history.forEach(turn => {
                    addChatBubble(turn.user, true);
                    addChatBubble(turn.assistant, false);
                });
            } else {
                addChatBubble("No messages found in this session.", false);
            }
        } catch (err) {
            console.error('Failed to load chat history', err);
            addChatBubble("Error loading chat history.", false);
        }
    }

    async function renameSession(sessionId, newName) {
        try {
            const res = await fetch(`${API_BASE}/rename_chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: USER_ID, session_id: sessionId, new_name: newName })
            });
            const data = await res.json();
            if (!res.ok) alert('Error: ' + data.error);
        } catch (err) {
            console.error('Rename failed', err);
        }
    }

    // Start a new chat
    function startNewChat() {
        SESSION_ID = null;
        chatWindow.innerHTML = '';
        updateNewChatButtonVisibility();
        chatInput.focus();
    }

    async function sendMessage() {
        const message = chatInput.value.trim();
        if (!message) return;

        addChatBubble(message, true);
        chatInput.value = '';

        try {
            const body = { user_id: USER_ID, question: message };
            if (SESSION_ID) body.session_id = SESSION_ID;

            const response = await fetch(`${API_BASE}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            const data = await response.json();

            if (response.ok) {
                SESSION_ID = data.session_id;
                addChatBubble(data.response, false);
                loadSessions(); // Reload sessions to show the new chat
            } else {
                addChatBubble('Error: ' + data.error, false);
            }
        } catch (error) {
            console.error('API call failed:', error);
            addChatBubble('Sorry, something went wrong.', false);
        }
    }

    // Event listeners
    sendButton.addEventListener('click', sendMessage);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    chatWindow.addEventListener('scroll', () => {
        const atBottom = chatWindow.scrollHeight - chatWindow.scrollTop <= chatWindow.clientHeight + 100;
        scrollToBottomBtn.classList.toggle('visible', !atBottom);
    });

    scrollToBottomBtn.addEventListener('click', () => {
        chatWindow.scrollTo({ top: chatWindow.scrollHeight, behavior: 'smooth' });
    });

    // Load initial session list
    loadSessions();
});