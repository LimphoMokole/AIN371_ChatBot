document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.querySelector('.chat-input');
    const sendButton = document.querySelector('.send-btn');
    const micButton = document.querySelector('.mic-icon');
    const chatWindow = document.querySelector('.chat-window');
    const sidebar = document.querySelector('.sidebar-chat');
    const voiceStatus = document.getElementById('voice-status');
    
    // Dynamic API base - automatically detects if running locally or on network
    const API_BASE = `http://${window.location.hostname}:5000`;
    
    const USER_ID = 'test_user';
    let SESSION_ID = null;

    // Display connection info
    console.log(`🔗 Connecting to API at: ${API_BASE}`);
    console.log(`🌐 Current host: ${window.location.hostname}`);

    // Speech Recognition Setup
    let recognition = null;
    let isRecording = false;
    let speechSynthesis = window.speechSynthesis;
    let currentUtterance = null;

    // Voice status management
    function showVoiceStatus(type, message) {
        if (!voiceStatus) return;
        
        const statusIcon = voiceStatus.querySelector('.status-icon');
        const statusText = voiceStatus.querySelector('.status-text');
        
        voiceStatus.className = 'voice-status active';
        
        switch(type) {
            case 'listening':
                voiceStatus.classList.add('recording');
                statusIcon.textContent = '🔴';
                statusText.textContent = message || 'Listening...';
                break;
            case 'processing':
                voiceStatus.classList.add('processing');
                statusIcon.textContent = '⚡';
                statusText.textContent = message || 'Processing...';
                break;
            case 'speaking':
                voiceStatus.classList.add('speaking');
                statusIcon.textContent = '🔊';
                statusText.textContent = message || 'Speaking...';
                break;
            case 'error':
                voiceStatus.style.backgroundColor = '#ff4444';
                statusIcon.textContent = '❌';
                statusText.textContent = message || 'Error occurred';
                setTimeout(hideVoiceStatus, 3000);
                break;
        }
    }

    function hideVoiceStatus() {
        if (!voiceStatus) return;
        voiceStatus.className = 'voice-status';
    }

    // Initialize Speech Recognition
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
        
        recognition.onstart = () => {
            isRecording = true;
            micButton.classList.add('recording');
            micButton.innerHTML = '🔴';
            showVoiceStatus('listening');
            console.log('Speech recognition started');
        };
        
        recognition.onend = () => {
            isRecording = false;
            micButton.classList.remove('recording');
            micButton.innerHTML = '🎤';
            hideVoiceStatus();
            console.log('Speech recognition ended');
        };
        
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            const confidence = event.results[0][0].confidence;
            
            chatInput.value = transcript;
            showVoiceStatus('processing', `Heard: "${transcript}"`);
            
            console.log('Transcript:', transcript, 'Confidence:', confidence);
            
            // Auto-send after a short delay
            setTimeout(() => {
                hideVoiceStatus();
                if (chatInput.value.trim()) {
                    sendMessage();
                }
            }, 1000);
        };
        
        recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            isRecording = false;
            micButton.classList.remove('recording');
            micButton.innerHTML = '🎤';
            
            let errorMessage = '';
            switch(event.error) {
                case 'no-speech':
                    errorMessage = 'No speech detected';
                    break;
                case 'network':
                    errorMessage = 'Network error occurred';
                    break;
                case 'not-allowed':
                    errorMessage = 'Microphone access denied';
                    break;
                case 'audio-capture':
                    errorMessage = 'No microphone found';
                    break;
                default:
                    errorMessage = `Recognition error: ${event.error}`;
            }
            
            showVoiceStatus('error', errorMessage);
        };
    } else {
        // Fallback for unsupported browsers
        console.warn('Speech recognition not supported');
        micButton.style.opacity = '0.5';
        micButton.title = 'Speech recognition not supported in this browser';
    }

    // Microphone button event listener
    micButton.addEventListener('click', () => {
        if (!recognition) {
            alert('Speech recognition is not supported in your browser. Please use Chrome or Edge for the best experience.');
            return;
        }

        if (isRecording) {
            recognition.stop();
        } else {
            try {
                recognition.start();
            } catch (error) {
                console.error('Error starting recognition:', error);
                showVoiceStatus('error', 'Failed to start voice recognition');
            }
        }
    });

    // Text-to-Speech function
    function speakText(text, button) {
        // Stop any currently playing speech
        if (currentUtterance) {
            speechSynthesis.cancel();
        }

        // Create new utterance
        currentUtterance = new SpeechSynthesisUtterance(text);
        
        // Configure speech settings
        currentUtterance.rate = 0.9;
        currentUtterance.pitch = 1;
        currentUtterance.volume = 0.8;

        // Try to use a more natural voice
        const voices = speechSynthesis.getVoices();
        const preferredVoice = voices.find(voice => 
            voice.lang.includes('en') && 
            (voice.name.includes('Google') || voice.name.includes('Microsoft') || voice.name.includes('Natural'))
        ) || voices.find(voice => voice.lang.includes('en')) || voices[0];
        
        if (preferredVoice) {
            currentUtterance.voice = preferredVoice;
        }

        // Update button state
        button.innerHTML = '⏸️';
        button.title = 'Stop speaking';

        currentUtterance.onstart = () => {
            button.classList.add('speaking');
            showVoiceStatus('speaking', 'Reading response...');
        };

        currentUtterance.onend = () => {
            button.innerHTML = '🎙️';
            button.title = 'Read aloud';
            button.classList.remove('speaking');
            currentUtterance = null;
            hideVoiceStatus();
        };

        currentUtterance.onerror = (event) => {
            console.error('Speech synthesis error:', event.error);
            button.innerHTML = '🎙️';
            button.classList.remove('speaking');
            currentUtterance = null;
            showVoiceStatus('error', 'Speech playback failed');
        };

        // Start speaking
        speechSynthesis.speak(currentUtterance);
    }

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
            vocalBtn.title = 'Read aloud';

            const copyBtn = document.createElement('button');
            copyBtn.classList.add('copy-text-btn');
            copyBtn.innerHTML = '📄';
            copyBtn.title = 'Copy text';

            controls.appendChild(vocalBtn);
            controls.appendChild(copyBtn);
            bubbleContainer.appendChild(bubbleText);
            bubbleContainer.appendChild(controls);

            // Voice button event listener
            vocalBtn.addEventListener('click', () => {
                if (currentUtterance && speechSynthesis.speaking) {
                    speechSynthesis.cancel();
                    vocalBtn.innerHTML = '🎙️';
                    vocalBtn.title = 'Read aloud';
                    vocalBtn.classList.remove('speaking');
                    hideVoiceStatus();
                } else {
                    // Strip HTML tags for speech synthesis
                    const textToSpeak = message.replace(/<[^>]*>/g, '').replace(/\n+/g, ' ').trim();
                    speakText(textToSpeak, vocalBtn);
                }
            });

            copyBtn.addEventListener('click', () => {
                // Strip HTML tags for clipboard
                const textToCopy = message.replace(/<[^>]*>/g, '');
                navigator.clipboard.writeText(textToCopy).then(() => {
                    copyBtn.innerHTML = '✅';
                    setTimeout(() => {
                        copyBtn.innerHTML = '📄';
                    }, 2000);
                }).catch(() => {
                    // Fallback for older browsers
                    const textarea = document.createElement('textarea');
                    textarea.value = textToCopy;
                    document.body.appendChild(textarea);
                    textarea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textarea);
                    
                    copyBtn.innerHTML = '✅';
                    setTimeout(() => {
                        copyBtn.innerHTML = '📄';
                    }, 2000);
                });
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
            newChatBtn.style.display = chatWindow.children.length > 1 ? 'block' : 'none'; // >1 because scroll button is always there
        }
    }

    // Test API connection
    async function testConnection() {
        try {
            const response = await fetch(`${API_BASE}/list_sessions?user_id=${USER_ID}`);
            if (response.ok) {
                console.log('✅ Successfully connected to chatbot API');
                return true;
            } else {
                console.error('❌ API connection failed:', response.status);
                return false;
            }
        } catch (error) {
            console.error('❌ Failed to connect to API:', error);
            addChatBubble(`⚠️ Cannot connect to chatbot server at ${API_BASE}. Please make sure the server is running.`, false);
            return false;
        }
    }

    // Load sessions from backend
    // Replace your existing loadSessions function with this fixed version
async function loadSessions() {
    sidebar.innerHTML = '<h3 class="sidebar-header">Chats <button id="start-new-chat-btn" style="display:none">+</button></h3>';
    
    // Create the chat list container
    const chatList = document.createElement('ul');
    chatList.id = 'chat-list';
    
    try {
        const res = await fetch(`${API_BASE}/list_sessions?user_id=${USER_ID}`);
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();

        if (!data.sessions || data.sessions.length === 0) {
            const noChatsMessage = document.createElement('p');
            noChatsMessage.textContent = 'No saved chats';
            sidebar.appendChild(noChatsMessage);
        } else {
            data.sessions.forEach(sess => {
                // Create the main session entry
                const sessionEntry = document.createElement('li');
                sessionEntry.classList.add('session-entry');
                sessionEntry.setAttribute('data-chat-id', sess.session_id);

                // Create chat name span
                const chatName = document.createElement('span');
                chatName.classList.add('chat-name');
                chatName.textContent = sess.filename.replace('.txt', '');
                
                // Make the chat name clickable to resume session
                chatName.style.cursor = 'pointer';
                chatName.addEventListener('click', () => resumeSession(sess.session_id));

                // Create chat options container
                const chatOptions = document.createElement('div');
                chatOptions.classList.add('chat-options');

                // Create 3-dot menu button
                const menuBtn = document.createElement('button');
                menuBtn.classList.add('chat-menu-btn');
                menuBtn.innerHTML = '⋮';
                
                // Create dropdown menu
                const dropdown = document.createElement('ul');
                dropdown.classList.add('chat-menu-dropdown');

                // Create rename option
                const renameOption = document.createElement('li');
                renameOption.classList.add('rename-chat');
                renameOption.textContent = 'Rename';
                renameOption.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const newName = prompt("Enter new chat name:");
                    if (newName) {
                        await renameSession(sess.session_id, newName);
                        loadSessions();
                    }
                    // Close the dropdown
                    sessionEntry.classList.remove('active');
                });

                // Create delete option
                const deleteOption = document.createElement('li');
                deleteOption.classList.add('delete-chat');
                deleteOption.textContent = 'Delete Chat';
                deleteOption.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm('Are you sure you want to delete this chat?')) {
                        await deleteSession(sess.session_id);
                        loadSessions();
                    }
                    // Close the dropdown
                    sessionEntry.classList.remove('active');
                });

                // Add menu button click handler
                menuBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    // Close all other dropdowns first
                    document.querySelectorAll('.session-entry.active').forEach(entry => {
                        if (entry !== sessionEntry) {
                            entry.classList.remove('active');
                        }
                    });
                    // Toggle current dropdown
                    sessionEntry.classList.toggle('active');
                });

                // Assemble the dropdown
                dropdown.appendChild(renameOption);
                dropdown.appendChild(deleteOption);

                // Assemble chat options
                chatOptions.appendChild(menuBtn);
                chatOptions.appendChild(dropdown);

                // Assemble session entry
                sessionEntry.appendChild(chatName);
                sessionEntry.appendChild(chatOptions);

                // Add to chat list
                chatList.appendChild(sessionEntry);
            });

            // Add the chat list to sidebar
            sidebar.appendChild(chatList);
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
        addChatBubble(`⚠️ Failed to load chat sessions. Server may be unavailable.`, false);
    }
}

// Add this new function to handle delete functionality
async function deleteSession(sessionId) {
    try {
        const res = await fetch(`${API_BASE}/delete_chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: USER_ID, session_id: sessionId })
        });
        const data = await res.json();
        if (!res.ok) {
            alert('Error: ' + data.error);
        }
    } catch (err) {
        console.error('Delete failed', err);
        alert('Failed to delete chat');
    }
}

// Add this event listener to close dropdowns when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('.chat-options')) {
        document.querySelectorAll('.session-entry.active').forEach(entry => {
            entry.classList.remove('active');
        });
    }
});

    // Resume a session and load full chat history
    async function resumeSession(sessionId) {
        SESSION_ID = sessionId;
        chatWindow.innerHTML = '<button class="scroll-to-bottom-btn">⬇️</button>'; // Keep scroll button

        try {
            const res = await fetch(`${API_BASE}/load_session_history?user_id=${USER_ID}&session_id=${SESSION_ID}`);
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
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
        chatWindow.innerHTML = '<button class="scroll-to-bottom-btn">⬇️</button>'; // Keep scroll button
        updateNewChatButtonVisibility();
        chatInput.focus();
        
        // Stop any ongoing speech
        if (speechSynthesis.speaking) {
            speechSynthesis.cancel();
        }
        hideVoiceStatus();
    }

    async function sendMessage() {
        const message = chatInput.value.trim();
        if (!message) return;

        addChatBubble(message, true);
        chatInput.value = '';

        // Show loading indicator
        const loadingBubble = document.createElement('div');
        loadingBubble.className = 'llm-response-block';
        loadingBubble.innerHTML = '<div class="chat-bubble-responses">Thinking...</div>';
        chatWindow.appendChild(loadingBubble);
        chatWindow.scrollTop = chatWindow.scrollHeight;

        try {
            const body = { user_id: USER_ID, question: message };
            if (SESSION_ID) body.session_id = SESSION_ID;

            const response = await fetch(`${API_BASE}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            const data = await response.json();

            // Remove loading bubble
            if (loadingBubble.parentNode) {
                chatWindow.removeChild(loadingBubble);
            }

            if (response.ok) {
                SESSION_ID = data.session_id;
                addChatBubble(data.response, false);
                loadSessions(); // Reload sessions to show the new chat
            } else {
                addChatBubble('Error: ' + data.error, false);
            }
        } catch (error) {
            console.error('API call failed:', error);
            // Remove loading bubble on error
            if (loadingBubble.parentNode) {
                chatWindow.removeChild(loadingBubble);
            }
            addChatBubble('❌ Failed to send message. Please check if the server is running.', false);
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

    // Stop speech when starting new actions
    chatInput.addEventListener('focus', () => {
        if (speechSynthesis.speaking) {
            speechSynthesis.cancel();
            hideVoiceStatus();
        }
    });

    // Load voices when available
    if (speechSynthesis.onvoiceschanged !== undefined) {
        speechSynthesis.onvoiceschanged = () => {
            console.log('Available voices:', speechSynthesis.getVoices().length);
        };
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + M to toggle microphone
        if ((e.ctrlKey || e.metaKey) && e.key === 'm') {
            e.preventDefault();
            if (micButton && !micButton.disabled) {
                micButton.click();
            }
        }
        
        // Escape to stop speech
        if (e.key === 'Escape') {
            if (speechSynthesis.speaking) {
                speechSynthesis.cancel();
                hideVoiceStatus();
            }
            if (isRecording) {
                recognition.stop();
            }
        }
    });

    // Initialize - test connection and load sessions
    testConnection().then(connected => {
        if (connected) {
            loadSessions();
        }
    });
});

