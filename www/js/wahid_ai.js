/**
 * 🤖 Wahid AI Bridge
 * Routes legacy WahidAI / sendToAI calls to the active AI chat modal (#wahidAIModal).
 */

const WahidAI = {
    analyzeCode: async function (query) {
        if (window.openWahidAI) window.openWahidAI();
        const input = document.getElementById('aiUserInput');
        if (input) input.value = query;
        if (window.sendAIMessage) await window.sendAIMessage();
    }
};

function sendToAI() {
    if (window.sendAIMessage) {
        return window.sendAIMessage();
    }
}

window.WahidAI = WahidAI;
window.sendToAI = sendToAI;

console.log('✅ WahidAI Module Loaded');
