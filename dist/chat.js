// WebSocket Chat Client
class ChatClient {
    constructor() {
        this.ws = null;
        this.username = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
        this.userCount = 0;
        
        this.elements = {
            chatMessages: document.getElementById('chatMessages'),
            messageInput: document.getElementById('messageInput'),
            sendButton: document.getElementById('sendButton'),
            chatForm: document.getElementById('chatForm'),
            statusIndicator: document.getElementById('statusIndicator'),
            statusText: document.getElementById('statusText'),
            userCount: document.getElementById('userCount')
        };
        
        this.init();
    }
    
    init() {
        this.connect();
        this.setupEventListeners();
    }
    
    connect() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/chat`;
        
        console.log('Connecting to WebSocket:', wsUrl);
        
        try {
            this.ws = new WebSocket(wsUrl);
            this.setupWebSocketHandlers();
        } catch (error) {
            console.error('Failed to create WebSocket connection:', error);
            this.handleConnectionError();
        }
    }
    
    setupWebSocketHandlers() {
        this.ws.onopen = () => {
            console.log('WebSocket connected');
            this.reconnectAttempts = 0;
            this.updateConnectionStatus(true);
            this.enableInput();
            this.addSystemMessage('Connected to chat server!');
        };
        
        this.ws.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data);
                this.handleMessage(message);
            } catch (error) {
                console.error('Failed to parse message:', error);
            }
        };
        
        this.ws.onerror = (error) => {
            console.error('WebSocket error:', error);
            this.addSystemMessage('Connection error occurred');
        };
        
        this.ws.onclose = () => {
            console.log('WebSocket disconnected');
            this.updateConnectionStatus(false);
            this.disableInput();
            this.handleReconnect();
        };
    }
    
    handleMessage(message) {
        switch (message.type) {
            case 'message':
                this.addChatMessage(message);
                break;
            case 'join':
                this.userCount++;
                this.updateUserCount();
                this.addSystemMessage(`${message.username} ${message.text}`);
                break;
            case 'leave':
                this.userCount = Math.max(0, this.userCount - 1);
                this.updateUserCount();
                this.addSystemMessage(`${message.username} ${message.text}`);
                break;
            default:
                console.log('Unknown message type:', message.type);
        }
        
        // Store username from welcome message
        if (message.username === 'System' && message.text.includes('Welcome to the chat,')) {
            const match = message.text.match(/Welcome to the chat, (.+)!/);
            if (match) {
                this.username = match[1];
                console.log('Username set to:', this.username);
            }
        }
    }
    
    addChatMessage(message) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message';
        
        // Check if this is our own message
        if (message.username === this.username) {
            messageDiv.classList.add('own');
        }
        
        const messageContent = document.createElement('div');
        messageContent.className = 'message-content';
        
        const header = document.createElement('div');
        header.className = 'message-header';
        header.textContent = message.username;
        
        const text = document.createElement('div');
        text.className = 'message-text';
        text.textContent = message.text;
        
        const time = document.createElement('div');
        time.className = 'message-time';
        time.textContent = this.formatTime(new Date(message.timestamp));
        
        messageContent.appendChild(header);
        messageContent.appendChild(text);
        messageContent.appendChild(time);
        messageDiv.appendChild(messageContent);
        
        this.elements.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }
    
    addSystemMessage(text) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message system';
        
        const messageContent = document.createElement('div');
        messageContent.className = 'message-content';
        messageContent.textContent = text;
        
        messageDiv.appendChild(messageContent);
        this.elements.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }
    
    sendMessage(text) {
        if (!text.trim() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
            return;
        }
        
        const message = {
            text: text.trim()
        };
        
        try {
            this.ws.send(JSON.stringify(message));
            this.elements.messageInput.value = '';
        } catch (error) {
            console.error('Failed to send message:', error);
            this.addSystemMessage('Failed to send message');
        }
    }
    
    setupEventListeners() {
        this.elements.chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.sendMessage(this.elements.messageInput.value);
        });
        
        // Send message on Enter key
        this.elements.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage(this.elements.messageInput.value);
            }
        });
    }
    
    updateConnectionStatus(connected) {
        if (connected) {
            this.elements.statusIndicator.classList.add('connected');
            this.elements.statusText.textContent = 'Connected';
        } else {
            this.elements.statusIndicator.classList.remove('connected');
            this.elements.statusText.textContent = 'Disconnected';
        }
    }
    
    updateUserCount() {
        this.elements.userCount.textContent = `${this.userCount} user${this.userCount !== 1 ? 's' : ''} online`;
    }
    
    enableInput() {
        this.elements.messageInput.disabled = false;
        this.elements.sendButton.disabled = false;
        this.elements.messageInput.focus();
    }
    
    disableInput() {
        this.elements.messageInput.disabled = true;
        this.elements.sendButton.disabled = true;
    }
    
    handleReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.addSystemMessage('Maximum reconnection attempts reached. Please refresh the page.');
            return;
        }
        
        this.reconnectAttempts++;
        const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
        
        this.addSystemMessage(`Reconnecting in ${delay / 1000} seconds... (Attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
        
        setTimeout(() => {
            this.connect();
        }, delay);
    }
    
    handleConnectionError() {
        this.updateConnectionStatus(false);
        this.disableInput();
        this.addSystemMessage('Failed to connect to chat server');
        this.handleReconnect();
    }
    
    scrollToBottom() {
        this.elements.chatMessages.scrollTop = this.elements.chatMessages.scrollHeight;
    }
    
    formatTime(date) {
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    }
}

// Initialize chat client when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new ChatClient();
});

