/**
 * 🛠️ WahidProDG 2026+ - Clean Navigation, 17-Icon Mobile Dock Sync, Drawer & Popover Controller
 */

document.addEventListener('DOMContentLoaded', () => {
    const menuToggle = document.getElementById('menu-toggle') || document.querySelector('.menu-toggle');
    const sidebar = document.getElementById('sidebar');
    const closeBtns = document.querySelectorAll('#sidebar .close-btn');

    if (menuToggle) {
        menuToggle.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSidebar();
        });
    }

    closeBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeSidebar();
        });
    });

    document.addEventListener('click', (e) => {
        if (sidebar && sidebar.classList.contains('active') &&
            !sidebar.contains(e.target) &&
            (!menuToggle || !menuToggle.contains(e.target))) {
            closeSidebar();
        }

        const langWrap = document.getElementById('langDropdownWrap');
        const langPop = document.getElementById('langMenuPopover');
        if (langPop && langPop.classList.contains('open') &&
            (!langWrap || !langWrap.contains(e.target)) &&
            !langPop.contains(e.target)) {
            langPop.classList.remove('open');
        }
    });
});

function syncSidebarBackdrop(isOpen) {
    const backdrop = document.getElementById('sidebarBackdrop');
    if (backdrop) backdrop.classList.toggle('active', !!isOpen);
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    const isNowOpen = sidebar.classList.toggle('active');
    syncSidebarBackdrop(isNowOpen);
}

function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.remove('active');
    syncSidebarBackdrop(false);
}

function openSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.add('active');
    syncSidebarBackdrop(true);
}

function switchInnovationSuite(suite = 'v10') {
    const clean = ['v7', 'v8', 'v9', 'v10'].includes(suite) ? suite : 'v10';
    window._activeInnovationSuite = clean;
    const panels = {
        v7: document.getElementById('innovationsWorkspace'),
        v8: document.getElementById('enterpriseWorkspace'),
        v9: document.getElementById('v9InnovationsWorkspace'),
        v10: document.getElementById('v10InnovationsWorkspace')
    };
    Object.entries(panels).forEach(([k, el]) => {
        if (el) el.style.display = (k === clean) ? 'block' : 'none';
    });
    document.querySelectorAll('#innovationSuiteSwitcher .suite-switch-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.suite === clean);
    });
    if (clean === 'v7' && window.AIInnovationsV6) window.AIInnovationsV6.render();
    else if (clean === 'v8' && window.EnterpriseProHub) window.EnterpriseProHub.render();
    else if (clean === 'v9' && window.InnovationsV9Pro) window.InnovationsV9Pro.render();
    else if (clean === 'v10' && window.InnovationsV10Ultra) window.InnovationsV10Ultra.render();
}
window.switchInnovationSuite = switchInnovationSuite;

function switchPage(pageName) {
    let rawName = String(pageName || 'dashboardPage').replace(/Page$/, '');
    if (rawName === 'home') rawName = 'dashboard';

    // Seamless deduplication aliases (24 -> 21 distinct pages!)
    let targetSuite = null;
    let scrollToBg = false;
    if (rawName === 'background') {
        rawName = 'themes';
        scrollToBg = true;
    } else if (rawName === 'enterprise') {
        rawName = 'innovations';
        targetSuite = 'v8';
    } else if (rawName === 'v9innovations') {
        rawName = 'innovations';
        targetSuite = 'v9';
    } else if (rawName === 'v10innovations') {
        rawName = 'innovations';
        targetSuite = 'v10';
    }

    const pageId = rawName + 'Page';

    const pages = document.querySelectorAll('.page, section[id$="Page"]');
    pages.forEach(p => {
        p.style.display = 'none';
        p.classList.remove('active');
    });

    const navId = rawName;

    // 1. Desktop / Drawer Sidebar active state
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.page === navId);
    });

    // 2. 6-Tab Sequential Workflow Ribbon active state + smooth scroll
    document.querySelectorAll('.wf-tab').forEach(tab => {
        const isAct = tab.dataset.wf === navId;
        tab.classList.toggle('active', isAct);
        if (isAct && typeof tab.scrollIntoView === 'function') {
            try { tab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {}
        }
    });

    // 3. Unified 21-Icon Mobile Bottom Dock active highlight + auto-center scroll
    document.querySelectorAll('#mobileDockTrack .dock-btn').forEach(btn => {
        const isAct = btn.dataset.dock === navId;
        btn.classList.toggle('active', isAct);
        if (isAct && typeof btn.scrollIntoView === 'function') {
            try { btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {}
        }
    });

    const targetPage = document.getElementById(pageId);
    if (targetPage) {
        targetPage.style.display = 'block';
        requestAnimationFrame(() => targetPage.classList.add('active'));
    }

    // Trigger page-specific workspace rendering
    if (navId === 'aiadvisor' && window.AIMechanicAdvisor) {
        window.AIMechanicAdvisor.analyzeAndRender();
    } else if (navId === 'reports' && typeof window.renderPrintableReportSheet === 'function') {
        window.renderPrintableReportSheet();
    } else if (navId === 'dtc') {
        if (window.AutoRepairPro) window.AutoRepairPro.renderAllMounts();
        if (typeof window.renderMultiSystemScanGrid === 'function') window.renderMultiSystemScanGrid();
        if (typeof window.ensureDtcEncyclopediaInit === 'function') window.ensureDtcEncyclopediaInit();
    } else if (navId === 'modules' && typeof window.renderEcuModulesPage === 'function') {
        window.renderEcuModulesPage();
    } else if (navId === 'updates' && window.LiveUpdatesHub) {
        window.LiveUpdatesHub.renderHubPage();
    } else if (navId === 'themes' && window.BgStudio) {
        window.BgStudio.renderAllMounts();
        if (scrollToBg) {
            setTimeout(() => {
                const el = document.getElementById('pageBgStudioMount');
                if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 90);
        }
    } else if (navId === 'bcmkeyless' && window.UniversalBodyKeyless) {
        window.UniversalBodyKeyless.render();
    } else if (navId === 'keyimmo' && window.KeyImmoPro) {
        window.KeyImmoPro.render();
    } else if (navId === 'gearbox' && window.GearboxProSuite) {
        window.GearboxProSuite.render();
    } else if (navId === 'maps' && window.WorldMapsCenter) {
        window.WorldMapsCenter.render();
    } else if (navId === 'innovations') {
        switchInnovationSuite(targetSuite || window._activeInnovationSuite || 'v10');
    } else if (navId === 'security') {
        if (window.WahidSecurityLock) window.WahidSecurityLock.renderAllMounts();
        if (window.WahidOwnerControl) window.WahidOwnerControl.renderOwnerPanel();
    } else if (navId === 'settings') {
        if (window.WahidSecurityLock) window.WahidSecurityLock.renderAllMounts();
    } else if (navId === 'battery' && window.HybridPro) {
        window.HybridPro.renderEvBmsPanel();
    } else if (navId === 'coding') {
        if (window.EngineOilPro) window.EngineOilPro.renderCodingMount();
        if (window.WorkshopProV6) window.WorkshopProV6.renderCodingV6Extensions();
    } else if (navId === 'tests') {
        if (window.WorkshopProV6 && typeof window.WorkshopProV6.renderTestsChassisExtensions === 'function') {
            window.WorkshopProV6.renderTestsChassisExtensions();
        }
    } else if (navId === 'live') {
        if (window.EngineOilPro) window.EngineOilPro.renderLiveMount();
        if (window.WorkshopProV6) window.WorkshopProV6.renderOscilloscopePanel();
    } else if (navId === 'dashboard') {
        if (window.AutoRepairPro) window.AutoRepairPro.renderAllMounts();
        if (window.AIInnovationsV6) window.AIInnovationsV6.renderDashboardWeaknessStrip();
        if (window.EngineOilPro) window.EngineOilPro.renderDashboardMount();
    }

    if (window.WahidOwnerControl && typeof window.WahidOwnerControl.sendHeartbeat === 'function') {
        setTimeout(() => window.WahidOwnerControl.sendHeartbeat(), 120);
    }

    if (typeof window.refreshAllScrollEdgeFades === 'function') {
        setTimeout(() => window.refreshAllScrollEdgeFades(), 80);
    }

    if (window.innerWidth <= 1080) {
        closeSidebar();
    }
}

window.showPage = switchPage;
window.switchPage = switchPage;
window.toggleSidebar = toggleSidebar;
window.openSidebar = openSidebar;
window.closeSidebar = closeSidebar;

window.addEventListener('load', () => {
    switchPage('dashboardPage');
});
