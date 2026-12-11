/* 🌐 WahidProDG - Global DTC Cloud Engine */
/* Main Controller for Fault Search */

const GlobalDTC = {
    // Controller Logic
    search: async function (errorCode) {
        console.log("🔍 GlobalDTC: Searching for " + errorCode);

        // 1. Voice Announcement
        if (window.WahidVoice) {
            WahidVoice.speak(`جاري البحث عن العطل ${errorCode} في السيرفر العالمي`);
        }

        try {
            // 2. Lookup via CloudSync (local AI_DATABASE + optional remote)
            let data = null;
            if (window.CloudSync && CloudSync.lookupDTC) {
                data = await CloudSync.lookupDTC(errorCode);
            }

            // 3. Process Result
            if (data && data.found) {
                this.displayResult(data);
            } else {
                // Fallback to AI engine (local DB + cloud model)
                console.log("❌ Code not found in DB, checking AI...");
                if (window.WahidAI && WahidAI.analyzeCode) {
                    WahidAI.analyzeCode(errorCode);
                }
            }
        } catch (error) {
            console.error("Cloud Search Error:", error);
            if (window.WahidAI && WahidAI.analyzeCode) {
                WahidAI.analyzeCode(errorCode);
            }
        }
    },

    // Display Logic
    displayResult: function (res) {
        const chatBox = document.getElementById('aiChat');
        if (!chatBox) return;

        chatBox.innerHTML += `
            <div class="result-card glass-card animate__animated animate__fadeInUp" style="border-left: 4px solid #ef4444; margin: 10px 0; padding: 15px;">
                <div style="display:flex; justify-content:space-between;">
                    <h4 style="color:#ef4444; margin:0;">⚠️ العطل: ${res.code}</h4>
                    <span style="font-size:0.8rem; background:rgba(34,197,94,0.1); color:#22c55e; padding:2px 8px; border-radius:4px;">Global DB ✅</span>
                </div>
                
                <div style="margin-top:10px;">
                    <p style="margin-bottom:5px;"><strong>الوصف:</strong> ${res.description_ar}</p>
                    <p style="margin-bottom:5px;"><strong>الأسباب:</strong> ${res.causes_ar}</p>
                    <div style="background:rgba(255,255,255,0.05); padding:10px; border-radius:6px; margin-top:8px;">
                        <strong>💡 الحل المقترح:</strong> ${res.fix_ar}
                    </div>
                </div>

                <div class="action-buttons" style="margin-top:10px; display:flex; gap:10px;">
                    <button class="glass-btn btn-sm" onclick="WahidVoice.speak('${res.description_ar}')">🔊 نطق</button>
                    <button class="glass-btn btn-sm" onclick="window.open('https://www.google.com/search?q=DTC+${res.code}', '_system')">🌍 Google</button>
                </div>
            </div>
        `;
        chatBox.scrollTop = chatBox.scrollHeight;

        if (window.WahidVoice) {
            WahidVoice.speak("تم العثور على النتائج في قاعدة البيانات العالمية");
        }
    }
};

window.GlobalDTC = GlobalDTC;
console.log("✅ Global DTC Cloud Engine Loaded");
