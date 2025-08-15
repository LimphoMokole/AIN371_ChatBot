document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.querySelector('.chat-input');
    const sendButton = document.querySelector('.send-btn');
    const chatWindow = document.querySelector('.chat-window');

    // Theme functionality
    const themeToggleBtn = document.querySelector('.theme-toggle-btn');
    const themeDropdown = document.querySelector('.theme-dropdown');
    const lightModeBtn = document.querySelector('.light-mode-btn');
    const darkModeBtn = document.querySelector('.dark-mode-btn');
    const body = document.body;

    // Scroll-to-bottom button
    const scrollToBottomBtn = document.querySelector('.scroll-to-bottom-btn');

    // Load saved theme from localStorage
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        body.classList.add('dark-mode');
    }

    // Toggle dropdown visibility
    themeToggleBtn.addEventListener('click', () => {
        themeDropdown.classList.toggle('active');
    });

    // Close dropdown if user clicks outside of it
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.theme-selection')) {
            themeDropdown.classList.remove('active');
        }
    });

    // Switch to Light Mode
    lightModeBtn.addEventListener('click', () => {
        body.classList.remove('dark-mode');
        localStorage.setItem('theme', 'light');
    });

    // Switch to Dark Mode
    darkModeBtn.addEventListener('click', () => {
        body.classList.add('dark-mode');
        localStorage.setItem('theme', 'dark');
    });

    // Function to add a new chat bubble
    function addChatBubble(message, isUser = true) {
        const bubbleContainer = document.createElement('div');
        const bubbleText = document.createElement('div');
        bubbleText.textContent = message;

        if (isUser) {
            // User query bubble
            bubbleContainer.classList.add('query-bubble-container');
            bubbleText.classList.add('query-bubble');
            bubbleContainer.appendChild(bubbleText);
        } else {
            // LLM response bubble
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

            // Add event listeners for copy text
            copyBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(message);
                alert('Text copied!');
            });
        }

        chatWindow.appendChild(bubbleContainer);
        chatWindow.scrollTop = chatWindow.scrollHeight; // Auto-scroll to the latest message
    }

    // Event listener for the send button
    sendButton.addEventListener('click', () => {
        const message = chatInput.value.trim();
        if (message) {
            addChatBubble(message, true); // Add user query bubble
            chatInput.value = '';

            // Simulate an LLM response after a short delay
            setTimeout(() => {
                addChatBubble("This is a simulated response to your query: '" + message + "'.", false);
            }, 1000);
        }
    });

    // Allow sending with the Enter key
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendButton.click();
        }
    });

    // Scroll-to-bottom button logic
    chatWindow.addEventListener('scroll', () => {
        const atBottom = chatWindow.scrollHeight - chatWindow.scrollTop <= chatWindow.clientHeight + 100;
        if (!atBottom) {
            scrollToBottomBtn.classList.add('visible');
        } else {
            scrollToBottomBtn.classList.remove('visible');
        }
    });

    scrollToBottomBtn.addEventListener('click', () => {
        chatWindow.scrollTo({
            top: chatWindow.scrollHeight,
            behavior: 'smooth'
        });
    });
});