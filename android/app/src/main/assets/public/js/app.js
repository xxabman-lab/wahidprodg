/**
 * ===========================================================
 * WahidProDG 2026+ - MAIN APPLICATION LOGIC (FINAL MERGE)
 * ===========================================================
 * Modules: OBD Bridge, chat.z.ai Integration, UI Interactions
 */

/* ==========================================
   1. OBD BRIDGE (من الكود الأول)
   ========================================== */

const OBD_CONFIG = {
    IP: '192.168.0.10',
    PORT: 35000
};

let socket = null;

function connectOBDII() {
    console.log("🚀 Trying to connect to OBDII...");
    updateConnectionStatus(false, "جاري الاتصال...");

    try {
        socket = new WebSocket(`ws://${OBD_CONFIG.IP}:${OBD_CONFIG.PORT}`);

        socket.onopen = () => {
            console.log("✅ OBDII Connected!");
            updateConnectionStatus(true, "متصل");
            sendATCommand("ATZ");
            setTimeout(() => sendATCommand("ATE0"), 500);
            setTimeout(() => sendATCommand("ATSP0"), 1000);
        };

        socket.onmessage = (event) => {
            if (window.processPIDData) window.processPIDData(event.data);
            else if (typeof processOBDData === 'function') processOBDData(event.data);
        };

        socket.onerror = (error) => {
            console.error("❌ OBDII Error:", error);
            updateConnectionStatus(false, "فشل");
        };

        socket.onclose = () => {
            console.log("⚠️ OBDII Disconnected");
            updateConnectionStatus(false, "مفصول");
        };

    } catch (e) {
        console.error("Exception:", e);
        updateConnectionStatus(false, "خطأ");
    }
}

function sendATCommand(command) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(command + "\r");
    } else {
        console.warn("Socket not open");
    }
}

function updateConnectionStatus(isConnected, text = "اتصال") {
    const statusDot = document.querySelector('.status-dot') || document.getElementById('connDot');
    const connText = document.getElementById('connText');

    if (statusDot) {
        if (isConnected) {
            statusDot.classList.add('connected');
            statusDot.classList.remove('disconnected');
        } else {
            statusDot.classList.remove('connected');
            statusDot.classList.add('disconnected');
        }
    }
    if (connText) connText.innerText = text;
}

window.connectToCar = connectOBDII;
window.sendOBDCommand = sendATCommand;


/* ==========================================
   2. AI ASSISTANT - chat.z.ai Integration (الكود الثاني)
   ========================================== */

const AI_API_URL = "https://chat.z.ai/api/chat";

async function askAI(question) {
    const chatBox = document.querySelector('.ai-chat');
    const inputField = document.querySelector('#aiInput');

    if (!question) return;

    // 1. إضافة رسالة المستخدم
    addMessageToUI('user', question);
    if (inputField) inputField.value = '';

    // 2. مؤشر التحميل
    const loadingId = addMessageToUI('bot', 'جاري التفكير...');

    try {
        // 3. إرسال الطلب
        const response = await fetch(AI_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                prompt: question
            })
        });

        if (!response.ok) throw new Error('Network response was not ok');

        const data = await response.json();

        // 4. استخراج الرد
        const aiReply = data.reply || data.text || data.message || "تم الاستلام ولكن لم يتم العثور على نص.";
        updateMessageInUI(loadingId, aiReply);

    } catch (error) {
        console.error("AI Error:", error);
        updateMessageInUI(loadingId, "عذراً، حدث خطأ في الاتصال.");
    }
}

function addMessageToUI(sender, text) {
    const chatBox = document.querySelector('.ai-chat');
    if (!chatBox) return;

    const msgDiv = document.createElement('div');
    const id = 'msg-' + Date.now();
    msgDiv.id = id;
    msgDiv.className = `ai-message ${sender}`;
    msgDiv.innerText = text;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
    return id;
}

function updateMessageInUI(id, newText) {
    const element = document.getElementById(id);
    if (element) element.innerText = newText;
}

// دوال فتح وإغلاق النافذة المنبثقة
window.sendToAI = function () {
    const input = document.getElementById('aiInput');
    if (input) askAI(input.value);
};

window.openWahidAI = function () {
    const modal = document.getElementById('wahidAIModal');
    if (modal) {
        modal.classList.add('active');
        const input = document.getElementById('aiInput');
        if (input) input.focus();
    }
};

window.closeWahidAI = function () {
    const modal = document.getElementById('wahidAIModal');
    if (modal) modal.classList.remove('active');
};


/* ==========================================
   3. UI & INTERACTIONS (القائمة والشريط)
   ========================================== */

document.addEventListener('DOMContentLoaded', () => {

    // --- A. Sidebar Logic ---
    const menuToggle = document.getElementById('menu-toggle');
    const sidebar = document.getElementById('sidebar');
    const logoContainer = document.querySelector('.logo-container');

    if (menuToggle && sidebar) {
        menuToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            sidebar.classList.toggle('active');
        });
    }

    if (logoContainer && sidebar) {
        logoContainer.addEventListener('click', () => sidebar.classList.remove('active'));
    }

    document.addEventListener('click', (e) => {
        if (sidebar && !sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
            sidebar.classList.remove('active');
        }
    });


    // --- B. Bottom Banner Logic ---
    const bottomBanner = document.getElementById('bottomBanner');
    const bottomToggle = document.getElementById('bottom-toggle');

    if (bottomBanner && bottomToggle) {
        bottomToggle.addEventListener('click', () => {
            bottomBanner.classList.toggle('collapsed');
        });
    }

    // --- C. AI Event Listeners ---
    const sendBtn = document.querySelector('.ai-send-btn');
    const inputField = document.querySelector('#aiInput');

    if (sendBtn && inputField) {
        sendBtn.addEventListener('click', () => askAI(inputField.value));
        inputField.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') askAI(inputField.value);
        });
    }
});
