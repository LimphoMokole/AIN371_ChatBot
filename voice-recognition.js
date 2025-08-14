/**
 * Voice Recognition Module
 * Provides speech-to-text functionality with multi-language support
 * Compatible with Web Speech API and includes fallback options
 */

class VoiceRecognitionManager {
    constructor() {
        this.recognition = null;
        this.isListening = false;
        this.currentLanguage = 'en-US';
        this.interimTranscript = '';
        this.finalTranscript = '';
        
        // Check browser support
        this.browserSupport = this.checkBrowserSupport();
        
        // Initialize speech recognition
        this.initSpeechRecognition();
        
        // Bind methods
        this.startListening = this.startListening.bind(this);
        this.stopListening = this.stopListening.bind(this);
        this.handleResult = this.handleResult.bind(this);
        this.handleError = this.handleError.bind(this);
    }
    
    /**
     * Check if browser supports speech recognition
     * @returns {boolean} Browser support status
     */
    checkBrowserSupport() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        return !!SpeechRecognition;
    }
    
    /**
     * Initialize speech recognition instance
     */
    initSpeechRecognition() {
        if (!this.browserSupport) {
            console.warn('Speech recognition not supported in this browser');
            return;
        }
        
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.recognition = new SpeechRecognition();
        
        // Configure recognition settings
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.lang = this.currentLanguage;
        
        // Set up event handlers
        this.recognition.onstart = () => {
            this.isListening = true;
            this.updateVoiceStatus('Listening...', true);
        };
        
        this.recognition.onresult = this.handleResult;
        this.recognition.onerror = this.handleError;
        this.recognition.onend = () => {
            this.isListening = false;
            this.updateVoiceStatus('', false);
        };
    }
    
    /**
     * Handle speech recognition results
     * @param {Event} event - Speech recognition result event
     */
    handleResult(event) {
        let interimTranscript = '';
        let finalTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            const confidence = event.results[i][0].confidence;
            
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }
        
        // Update the chat input with recognized text
        if (finalTranscript) {
            this.updateChatInput(finalTranscript);
            this.stopListening();
        } else if (interimTranscript) {
            this.updateVoiceStatus(`Recognizing: ${interimTranscript}`, true);
        }
    }
    
    /**
     * Handle speech recognition errors
     * @param {Event} event - Speech recognition error event
     */
    handleError(event) {
        console.error('Speech recognition error:', event.error);
        let errorMessage = 'Error occurred: ';
        
        switch(event.error) {
            case 'no-speech':
                errorMessage += 'No speech detected';
                break;
            case 'audio-capture':
                errorMessage += 'Audio capture failed';
                break;
            case 'not-allowed':
                errorMessage += 'Microphone access denied';
                break;
            case 'network':
                errorMessage += 'Network error occurred';
                break;
            default:
                errorMessage += event.error;
        }
        
        this.updateVoiceStatus(errorMessage, true);
        setTimeout(() => this.updateVoiceStatus('', false), 3000);
    }
    
    /**
     * Start speech recognition
     */
    startListening() {
        if (!this.browserSupport) {
            alert('Speech recognition is not supported in your browser. Please use Chrome, Edge, or Safari.');
            return;
        }
        
        if (!this.isListening) {
            try {
                this.recognition.lang = this.currentLanguage;
                this.recognition.start();
            } catch (error) {
                console.error('Error starting speech recognition:', error);
            }
        }
    }
    
    /**
     * Stop speech recognition
     */
    stopListening() {
        if (this.recognition && this.isListening) {
            this.recognition.stop();
        }
    }
    
    /**
     * Update the voice status indicator
     * @param {string} text - Status text to display
     * @param {boolean} visible - Whether to show the status
     */
    updateVoiceStatus(text, visible) {
        const voiceStatus = document.getElementById('voice-status');
        const voiceText = document.getElementById('voice-text');
        
        if (voiceStatus && voiceText) {
            voiceText.textContent = text;
            if (visible) {
                voiceStatus.classList.remove('hidden');
            } else {
                voiceStatus.classList.add('hidden');
            }
        }
    }
    
    /**
     * Update the chat input with recognized text
     * @param {string} text - Recognized speech text
     */
    updateChatInput(text) {
        const chatInput = document.getElementById('chat-input') || document.querySelector('.chat-input');
        if (chatInput) {
            chatInput.value = text;
            // Trigger input event for any listeners
            chatInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }
    
    /**
     * Set the language for speech recognition
     * @param {string} language - Language code (e.g., 'en-US', 'en-ZA', 'af-ZA')
     */
    setLanguage(language) {
        this.currentLanguage = language;
        if (this.recognition) {
            this.recognition.lang = language;
        }
    }
    
    /**
     * Get supported languages for the current browser
     * @returns {Array} Array of supported language codes
     */
    getSupportedLanguages() {
        // These are commonly supported languages across browsers
        return [
            'en-US', 'en-GB', 'en-ZA', 'en-CA', 'en-AU',
            'af-ZA', 'zu-ZA', 'st-ZA', 'tn-ZA', 've-ZA',
            'xh-ZA', 'nso-ZA', 'ts-ZA', 'sw-ZA', 'nl-NL',
            'fr-FR', 'de-DE', 'es-ES', 'it-IT', 'pt-PT',
            'ru-RU', 'ja-JP', 'ko-KR', 'zh-CN', 'ar-SA'
        ];
    }
}

// Initialize voice recognition when DOM is loaded
let voiceManager = null;

document.addEventListener('DOMContentLoaded', () => {
    voiceManager = new VoiceRecognitionManager();
    
    // Set up mic button event listener
    const micButton = document.getElementById('mic-button') || document.querySelector('.mic-icon');
    if (micButton) {
        micButton.addEventListener('click', () => {
            if (voiceManager.isListening) {
                voiceManager.stopListening();
            } else {
                voiceManager.startListening();
            }
        });
    }
    
    // Set up language selector
    const languageSelect = document.getElementById('voice-language');
    if (languageSelect && voiceManager) {
        languageSelect.addEventListener('change', (e) => {
            voiceManager.setLanguage(e.target.value);
        });
    }
    
    // Set up voice settings toggle
    const voiceSettingsBtn = document.getElementById('voice-settings-btn');
    const voiceSettings = document.getElementById('voice-settings');
    if (voiceSettingsBtn && voiceSettings) {
        voiceSettingsBtn.addEventListener('click', () => {
            voiceSettings.classList.toggle('hidden');
        });
    }
    
    // Set up voice cancel button
    const voiceCancel = document.getElementById('voice-cancel');
    if (voiceCancel) {
        voiceCancel.addEventListener('click', () => {
            voiceManager.stopListening();
        });
    }
});

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = VoiceRecognitionManager;
}
