/**
 * WahidProDG 2026+ - AI Assistant & Settings Integration
 * Supports Offline DTC DB + Google Gemini + OpenAI ChatGPT + DeepSeek
 * Automatically attaches live car context (brand, VIN, DTCs, voltage, temp).
 */

const AI_ASSISTANT_CONFIG = {
    geminiModels: ['gemini-2.0-flash', 'gemini-1.5-flash'],
    apiKey: '',
    systemPrompt: `أنت خبير تشخيص وبرمجة سيارات محترف اسمك "مساعد واحد الذكي" في تطبيق WahidProDG.
أجب دائماً بوضوح وباللغة العربية (إلا إذا سُئلت بلغة أخرى).
قدّم: معنى الكود، الأسباب المحتملة مرتبة من الأسهل للأصعب، طريقة الفحص العملي، والحل المقترح.`
};

function escapeHtmlSafe(text) {
    return String(text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function loadAPIKeys() {
    const savedGemini = localStorage.getItem('gemini_key') || '';
    const savedOpenAI = localStorage.getItem('openai_key') || '';
    const savedDeepSeek = localStorage.getItem('deepseek_key') || '';
    const savedModel = localStorage.getItem('ai_model') || 'local';

    AI_ASSISTANT_CONFIG.apiKey = savedGemini;

    const geminiInput = document.getElementById('geminiKey');
    const openaiInput = document.getElementById('openaiKey');
    const deepseekInput = document.getElementById('deepseekKey');
    const modelSelect = document.getElementById('aiModelSelect');

    if (geminiInput) geminiInput.value = savedGemini;
    if (openaiInput) openaiInput.value = savedOpenAI;
    if (deepseekInput) deepseekInput.value = savedDeepSeek;
    if (modelSelect) modelSelect.value = savedModel;

    if (window.AI_CONFIG) {
        AI_CONFIG.geminiKey = savedGemini;
        AI_CONFIG.openaiKey = savedOpenAI;
        AI_CONFIG.deepseekKey = savedDeepSeek;
        AI_CONFIG.model = savedModel;
    }
}

window.saveAPIKeys = function () {
    const geminiKey = document.getElementById('geminiKey')?.value.trim() || '';
    const openaiKey = document.getElementById('openaiKey')?.value.trim() || '';
    const deepseekKey = document.getElementById('deepseekKey')?.value.trim() || '';
    const model = document.getElementById('aiModelSelect')?.value || localStorage.getItem('ai_model') || 'local';

    localStorage.setItem('gemini_key', geminiKey);
    localStorage.setItem('openai_key', openaiKey);
    localStorage.setItem('deepseek_key', deepseekKey);
    localStorage.setItem('ai_model', model);

    AI_ASSISTANT_CONFIG.apiKey = geminiKey;
    if (window.AI_CONFIG) {
        AI_CONFIG.geminiKey = geminiKey;
        AI_CONFIG.openaiKey = openaiKey;
        AI_CONFIG.deepseekKey = deepseekKey;
        AI_CONFIG.model = model;
    }

    if (window.showToast) {
        showToast('✅ تم حفظ مفاتيح وإعدادات الذكاء الاصطناعي!', 'success');
    } else {
        alert('✅ تم حفظ مفاتيح API بنجاح!');
    }
};

function openWahidAI() {
    const modal = document.getElementById('wahidAIModal');
    if (modal) {
        modal.classList.add('active');
        setTimeout(() => document.getElementById('aiUserInput')?.focus(), 50);
    }
}

function closeWahidAI() {
    const modal = document.getElementById('wahidAIModal');
    if (modal) modal.classList.remove('active');
}

function getVehicleContextSummary() {
    const brand = document.getElementById('dashBrand')?.textContent || '';
    const model = document.getElementById('dashModel')?.textContent || '';
    const vin = document.getElementById('dashVin')?.textContent || '';
    const temp = document.getElementById('dashTemp')?.textContent || '';
    const rpm = document.getElementById('dashRpm')?.textContent || '';
    const volt = window.OBDBridge && OBDBridge.getLastVoltage ? OBDBridge.getLastVoltage() : null;
    const dtcs = Array.isArray(window.lastDetectedDTCs) && window.lastDetectedDTCs.length > 0
        ? window.lastDetectedDTCs.map(d => d.code).join(', ')
        : 'لا يوجد';
    return `السيارة: ${brand} ${model} | VIN: ${vin} | الحرارة: ${temp}°C | RPM: ${rpm} | البطارية: ${volt ? volt.toFixed(1) + 'V' : '--'} | الأعطال: ${dtcs}`;
}

async function sendAIMessage() {
    const input = document.getElementById('aiUserInput');
    const messagesContainer = document.getElementById('aiMessages');
    if (!input || !messagesContainer) return;

    const userMessage = input.value.trim();
    if (!userMessage) return;

    input.value = '';
    addMessageToChat('user', userMessage);

    const typingId = showTypingIndicator();
    try {
        const response = await getAIResponse(userMessage);
        removeTypingIndicator(typingId);
        addMessageToChat('bot', response);
    } catch (error) {
        removeTypingIndicator(typingId);
        addMessageToChat('bot', `❌ عذراً، حدث خطأ: ${escapeHtmlSafe(error.message)}`);
        console.error('AI Error:', error);
    }
}

function addMessageToChat(type, content) {
    const messagesContainer = document.getElementById('aiMessages');
    if (!messagesContainer) return;

    const messageDiv = document.createElement('div');
    messageDiv.className = `ai-message ${type}`;
    const avatar = type === 'bot' ? '🤖' : '👤';

    const rendered = type === 'user'
        ? escapeHtmlSafe(content)
        : formatMessage(escapeHtmlSafe(content));

    messageDiv.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <div class="message-content">${rendered}</div>
    `;

    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function formatMessage(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
}

function showTypingIndicator() {
    const messagesContainer = document.getElementById('aiMessages');
    const typingDiv = document.createElement('div');
    const id = 'typing-' + Date.now();
    typingDiv.id = id;
    typingDiv.className = 'ai-message bot';
    typingDiv.innerHTML = `
        <div class="message-avatar">🤖</div>
        <div class="message-content">
            <div class="typing-indicator"><span></span><span></span><span></span></div>
        </div>
    `;
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    return id;
}

function removeTypingIndicator(id) {
    document.getElementById(id)?.remove();
}

async function getAIResponse(userMessage) {
    const upper = userMessage.toUpperCase();

    // 1. Check unified local DTC DB (dtc_database.json) if a DTC code is mentioned
    const codeMatch = upper.match(/[PCBU][0-9A-F]{4}/);
    if (codeMatch && window.CloudSync) {
        const dtc = await CloudSync.lookupDTC(codeMatch[0]);
        if (dtc && dtc.found) {
            const stepsFmt = Array.isArray(dtc.steps_ar) && dtc.steps_ar.length > 0
                ? dtc.steps_ar.map(s => `• ${s}`).join('\n')
                : dtc.fix_ar;
            return `🔍 **${dtc.description_ar}**\n` +
                `*(${dtc.en})*\n\n` +
                `🔩 **القطعة المسؤولة:** ${dtc.part_ar} (${dtc.part_en})\n` +
                `📍 **الموقع في السيارة:** ${dtc.location_ar || ''}\n` +
                `💰 **السعر التقديري:** ${dtc.price}\n\n` +
                `⚠️ **الأسباب المحتملة:**\n• ${(dtc.causes_list_ar || [dtc.causes_ar]).join('\n• ')}\n\n` +
                `🛠️ **خطوات الإصلاح بالترتيب:**\n${stepsFmt}`;
        }
    }

    // 2. Check quick offline symptom / greeting guidance (only if not explicitly asking cloud model)
    const geminiKey = localStorage.getItem('gemini_key') || '';
    const openaiKey = localStorage.getItem('openai_key') || '';
    const deepseekKey = localStorage.getItem('deepseek_key') || '';
    const selectedModel = localStorage.getItem('ai_model') || (geminiKey ? 'gemini' : (openaiKey ? 'chatgpt' : (deepseekKey ? 'deepseek' : 'local')));

    // 3. Try Cloud AI when online and key is configured
    if (navigator.onLine) {
        const contextualPrompt = `${AI_ASSISTANT_CONFIG.systemPrompt}\n\n[معلومات السيارة الحالية]: ${getVehicleContextSummary()}\n\nسؤال المستخدم: ${userMessage}`;

        try {
            if (selectedModel === 'gemini' && geminiKey) {
                const res = await callGeminiAssistant(contextualPrompt, geminiKey);
                if (res) return res;
            } else if (selectedModel === 'chatgpt' && openaiKey) {
                const res = await callOpenAIAssistant(contextualPrompt, openaiKey);
                if (res) return res;
            } else if (selectedModel === 'deepseek' && deepseekKey) {
                const res = await callDeepseekAssistant(contextualPrompt, deepseekKey);
                if (res) return res;
            } else if (geminiKey) {
                const res = await callGeminiAssistant(contextualPrompt, geminiKey);
                if (res) return res;
            }
        } catch (e) {
            console.warn('Cloud AI fallback to local:', e.message);
        }
    }

    // 4. Local smart fallback
    if (window.callLocalAI) {
        const local = window.callLocalAI(userMessage);
        if (local) return local;
    }

    return getSmartLocalResponse(userMessage);
}

async function callGeminiAssistant(fullPrompt, apiKey) {
    if (!apiKey) throw new Error('No Gemini API Key');
    let lastErr = null;

    for (const model of AI_ASSISTANT_CONFIG.geminiModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: fullPrompt }] }],
                generationConfig: { maxOutputTokens: 900, temperature: 0.6 }
            })
        });
        if (response.ok) {
            const data = await response.json();
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) return text;
        } else {
            const errData = await response.json().catch(() => ({}));
            lastErr = new Error(errData.error?.message || `HTTP ${response.status}`);
        }
    }
    throw lastErr || new Error('Gemini request failed');
}

async function callOpenAIAssistant(fullPrompt, apiKey) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [{ role: 'user', content: fullPrompt }],
            max_tokens: 900
        })
    });
    if (!response.ok) throw new Error(`OpenAI ${response.status}`);
    const data = await response.json();
    return data.choices?.[0]?.message?.content || null;
}

async function callDeepseekAssistant(fullPrompt, apiKey) {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [{ role: 'user', content: fullPrompt }]
        })
    });
    if (!response.ok) throw new Error(`DeepSeek ${response.status}`);
    const data = await response.json();
    return data.choices?.[0]?.message?.content || null;
}

function getSmartLocalResponse(message) {
    const lower = message.toLowerCase();
    if (lower.includes('حرارة') || lower.includes('سخونة')) {
        return `**ارتفاع الحرارة** ⚠️\n• افحص مستوى سائل التبريد بعد أن يبرد المحرك\n• تأكد من عمل مروحة التبريد والثرموستات\n• تحقق من عدم وجود تسريب في الخراطيم`;
    }
    if (lower.includes('زيت')) {
        return `**صيانة الزيت** 🛢️\n• افحص مقياس الزيت والمحرك بارد\n• غيّر الزيت والفلتر كل 5000–10000 كم`;
    }
    if (lower.includes('wifi') || lower.includes('اتصال') || lower.includes('واي فاي')) {
        return `**مساعدة اتصال ELM327 WiFi** 📶\n1. شغّل سويتش السيارة (ON)\n2. اتصل بشبكة قطعة OBD (مثل WiFi_OBDII)\n3. إذا بقي الهاتف على "جاري الحصول على IP"، اضبط IP يدوياً: 192.168.0.11 والبوابة 192.168.0.10\n4. اضغط زر ⚙️ في الأعلى لفحص شبكة WiFi والاتصال.`;
    }
    return `🤖 **المساعد المحلي**\nلم أجد هذا السؤال في القاعدة المحلية.\nلتفعيل الذكاء الاصطناعي الكامل (Gemini / ChatGPT / DeepSeek): أدخل مفتاح API المجاني في **الإعدادات ← إعدادات الذكاء الاصطناعي** وتأكد من توفر الإنترنت (4G يعمل حتى أثناء اتصال WiFi بالسيارة!).`;
}

window.openSmartAI = openWahidAI;
window.openWahidAI = openWahidAI;
window.closeWahidAI = closeWahidAI;
window.sendAIMessage = sendAIMessage;
window.loadAPIKeys = loadAPIKeys;
window.getAIResponse = getAIResponse;

document.addEventListener('DOMContentLoaded', loadAPIKeys);
