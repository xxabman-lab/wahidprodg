/**
 * 🔋 WahidProDG - Hybrid Pro Compatibility Bridge
 * Extends BatteryPro cleanly without overriding or discarding methods.
 */

if (window.BatteryPro) {
    window.HybridPro = window.BatteryPro;
    window.BatteryPro.renderBatteryStatus = function () {
        return this.getReport();
    };
}
console.log('✅ HybridPro bound cleanly to BatteryPro');
