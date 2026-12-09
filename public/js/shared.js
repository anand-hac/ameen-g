(function () {
  const THEME_KEY = 'scholarai_theme';

  function applyTheme(isDark) {
    document.documentElement.classList.toggle('dark', Boolean(isDark));
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
    document.querySelectorAll('[data-theme-icon]').forEach(function (icon) {
      icon.textContent = isDark ? 'light_mode' : 'dark_mode';
    });
  }

  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'light') {
      applyTheme(false);
    } else if (savedTheme === 'dark') {
      applyTheme(true);
    }
  } catch {
    // ignore
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    const parts = String(name || 'Alex Rivera').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  async function apiFetch(url, options) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options && options.headers ? options.headers : {}),
      },
      ...options,
    });
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  function setupSidebarShell() {
    const sidebar = document.getElementById('sidebar');
    const sidebarBackdrop = document.getElementById('sidebar-backdrop');
    const expandSidebarBtn = document.getElementById('expand-sidebar-btn');
    const collapseSidebarBtn = document.getElementById('collapse-sidebar-btn');
    if (!sidebar || !expandSidebarBtn || !collapseSidebarBtn) return {};

    let collapsedDesktop = false;

    function openMobileSidebar() {
      sidebar.classList.remove('-translate-x-full');
      if (sidebarBackdrop) sidebarBackdrop.classList.remove('hidden');
    }

    function closeMobileSidebar() {
      if (window.innerWidth < 768) {
        sidebar.classList.add('-translate-x-full');
        if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
      }
    }

    expandSidebarBtn.addEventListener('click', function () {
      if (window.innerWidth < 768) {
        openMobileSidebar();
      } else {
        collapsedDesktop = false;
        sidebar.classList.remove('md:hidden');
        expandSidebarBtn.classList.add('md:hidden');
      }
    });

    if (sidebarBackdrop) {
      sidebarBackdrop.addEventListener('click', closeMobileSidebar);
    }

    collapseSidebarBtn.addEventListener('click', function () {
      if (window.innerWidth < 768) {
        closeMobileSidebar();
      } else {
        collapsedDesktop = !collapsedDesktop;
        sidebar.classList.toggle('md:hidden', collapsedDesktop);
        expandSidebarBtn.classList.toggle('md:hidden', !collapsedDesktop);
      }
    });

    return { closeMobileSidebar, openMobileSidebar };
  }

  async function syncProfileHeaderAndTheme() {
    try {
      const { profile } = await apiFetch('/api/profile');
      if (!profile) return null;

      applyTheme(profile.darkMode);

      document.querySelectorAll('[data-profile-name]').forEach(function (el) {
        el.textContent = profile.displayName;
      });
      document.querySelectorAll('[data-profile-initials]').forEach(function (el) {
        el.textContent = getInitials(profile.displayName);
      });
      document.querySelectorAll('[data-profile-tier]').forEach(function (el) {
        el.textContent = profile.studentPassVerified ? 'Student · Pass Active' : 'Student · Free';
      });
      return profile;
    } catch {
      return null;
    }
  }

  function setupThemeToggleButton(btnId) {
    const btn = document.getElementById(btnId || 'theme-toggle-btn');
    if (!btn) return;
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const icon = btn.querySelector('[data-theme-icon]');
    if (icon) icon.textContent = isCurrentlyDark ? 'light_mode' : 'dark_mode';

    btn.addEventListener('click', async function () {
      const nextDark = !document.documentElement.classList.contains('dark');
      applyTheme(nextDark);
      try {
        await apiFetch('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({ darkMode: nextDark }),
        });
      } catch {
        // localStorage already updated
      }
    });
  }

  async function loadSidebarPinnedLinks(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    try {
      const { conversations } = await apiFetch('/api/conversations');
      container.innerHTML = '';
      const pinned = (conversations || []).filter(function (c) { return c.isPinned; });
      const list = pinned.length > 0 ? pinned : (conversations || []).slice(0, 4);
      if (list.length === 0) {
        const li = document.createElement('li');
        li.className = 'px-3 py-1.5 font-body text-body-sm text-light-outline dark:text-dark-outline';
        li.textContent = 'No saved chats yet';
        container.appendChild(li);
        return;
      }
      list.forEach(function (conv) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '/?chat=' + encodeURIComponent(conv.id);
        a.className =
          'block px-3 py-1.5 rounded-lg font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface truncate';
        a.textContent = conv.title;
        li.appendChild(a);
        container.appendChild(li);
      });
    } catch {
      // ignore
    }
  }

  window.ScholarShared = {
    applyTheme,
    escapeHtml,
    getInitials,
    apiFetch,
    setupSidebarShell,
    syncProfileHeaderAndTheme,
    setupThemeToggleButton,
    loadSidebarPinnedLinks,
  };
})();
