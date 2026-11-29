
  const authStatus = document.getElementById("auth-status");
  const registerForm = document.getElementById("register-form");
  const loginForm = document.getElementById("login-form");
  const authTitle = document.getElementById("auth-title");
  const authDescription = document.getElementById("auth-description");

  function showAuthMessage(message, isError = false) {
    authStatus.textContent = message;
    authStatus.classList.toggle("error", isError);
  }
  function setAuthMode(hasUsers, showRegister = !hasUsers) {
    const registering = !hasUsers || showRegister;
    registerForm.hidden = !registering;
    loginForm.hidden = registering;
    document.getElementById("auth-switch").hidden = !hasUsers;
    authTitle.textContent = registering ? (hasUsers ? "Buat akun Tamu" : "Buat akun pertama") : "Login";
    authDescription.textContent = registering
      ? (hasUsers ? "Akun baru otomatis mendapat akses Tamu." : "Database masih kosong. Akun pertama otomatis mendapat akses Admin.")
      : "Masuk menggunakan akun yang sudah terdaftar.";
    document.getElementById("auth-switch").textContent = registering ? "Sudah punya akun? Login" : "Belum punya akun? Buat akun Tamu";
  }
  async function api(path, payload) {
    const response = await fetch(path, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : {},
      body: payload ? JSON.stringify(payload) : undefined,
      credentials: "same-origin"
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Permintaan gagal.");
    return data;
  }
  async function refreshAuth() {
    try {
      const data = await api("/api/auth/status");
      if (data.authenticated) {
        enterOffice(data.user);
      } else {
        setAuthMode(data.user_count > 0);
      }
    } catch (error) {
      showAuthMessage("Tidak dapat terhubung ke server. Jalankan server.py lalu buka alamat localhost.", true);
      registerForm.hidden = true;
      loginForm.hidden = true;
    }
  }
  function waitForPageReady() {
    const pageReady = document.readyState === "complete"
      ? Promise.resolve()
      : new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
    const fontsReady = document.fonts?.ready || Promise.resolve();
    return Promise.all([pageReady, fontsReady]);
  }
  async function showOfficeLoading(message = "Menyiapkan Virtual Office...") {
    const overlay = document.getElementById("office-loading");
    overlay.querySelector(".office-loading-content span:last-child").textContent = message;
    overlay.hidden = false;
    overlay.classList.add("show");

    const startedAt = performance.now();
    await Promise.all([
      waitForPageReady(),
      new Promise(resolve => window.setTimeout(
        resolve,
        Math.max(0, 3000 - (performance.now() - startedAt))
      ))
    ]);
  }
  function hideOfficeLoading() {
    const overlay = document.getElementById("office-loading");
    overlay.classList.remove("show");
    overlay.hidden = true;
  }
  async function enterOffice(user) {
    document.body.classList.add("authenticated");
    document.body.classList.toggle("guest-mode", user.role === "guest");
    const role = document.getElementById("user-role");
    const avatar = document.querySelector(".avatar");
    role.textContent = user.role === "admin" ? "ADMIN" : "TAMU";
    avatar.textContent = user.username.slice(0, 1).toUpperCase();
    avatar.title = user.username;

    await showOfficeLoading();
    hideOfficeLoading();
  }
  document.getElementById("auth-switch").addEventListener("click", () => {
    setAuthMode(true, !loginForm.hidden);
    showAuthMessage("");
  });
  registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(registerForm);
    try {
      await api("/api/auth/register", { username: form.get("username"), password: form.get("password") });
      registerForm.reset();
      setAuthMode(true);
      loginForm.elements.username.value = form.get("username");
      showAuthMessage("Akun berhasil dibuat. Silakan login ulang untuk masuk.");
      loginForm.elements.password.focus();
    } catch (error) { showAuthMessage(error.message, true); }
  });
  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(loginForm);
    try {
      const data = await api("/api/auth/login", { username: form.get("username"), password: form.get("password") });
      loginForm.reset();
      enterOffice(data.user);
    } catch (error) { showAuthMessage(error.message, true); }
  });
  document.getElementById("logout-button").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;

    const overlay = document.createElement("div");
    overlay.className = "office-loading show";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = '<div class="office-loading-content"><span class="office-loading-spinner" aria-hidden="true"></span><span>Keluar dari Virtual Office...</span></div>';
    document.body.append(overlay);

    const loadingReady = (async () => {
      const startedAt = performance.now();
      await Promise.all([
        waitForPageReady(),
        new Promise(resolve => window.setTimeout(
          resolve,
          Math.max(0, 3000 - (performance.now() - startedAt))
        ))
      ]);
    })();

    try {
      await Promise.all([api("/api/auth/logout", {}), loadingReady]);
      window.location.reload();
    } catch (error) {
      await loadingReady;
      overlay.remove();
      button.disabled = false;
      showAuthMessage(error.message, true);
    }
  });
  async function runTestScenario(path) {
    if (!confirm("Mode pengujian akan menghapus seluruh akun di database lalu mengatur skenario yang dipilih. Lanjutkan?")) return;
    try {
      await api(path, {});
      await api("/api/auth/logout", {}).catch(() => {});
      window.location.reload();
    } catch (error) { showAuthMessage(error.message, true); }
  }
  document.getElementById("test-empty").addEventListener("click", () => runTestScenario("/api/dev/reset-empty"));
  document.getElementById("test-demo").addEventListener("click", () => runTestScenario("/api/dev/seed-demo"));
  refreshAuth();

const descriptions = {
    "Dashboard":"Ringkasan informasi dan perkembangan perusahaan KOTA KITA.",
    "Departemen":"Struktur departemen, daftar worker, tanggung jawab, dan status operasional.",
    "To-Do List":"Antrean pekerjaan perusahaan yang disusun berdasarkan tingkat urgensi.",
    "Tugas":"Pusat koordinasi, diskusi, dan pelaksanaan tugas lintas departemen.",
    "Laporan":"Laporan aktivitas, kendala, tindak lanjut, dan hasil kerja setiap departemen.",
    "Tambah Ruang":"Pengelolaan ruangan dan penempatan departemen di dalam kantor virtual."
  };

  const brandMark = document.querySelector(".brand-mark");
  if (window.lucide) lucide.createIcons();
  const brandName = document.querySelector(".brand-name");
  const brandSub = document.querySelector(".brand-sub");
  const settingsBackdrop = document.getElementById("settings-backdrop");
  const nameInput = document.getElementById("company-name-input");
  const subtitleInput = document.getElementById("company-subtitle-input");
  const fileInput = document.getElementById("logo-file-input");
  const logoPreview = document.getElementById("logo-preview");
  const settingsStatus = document.getElementById("settings-status");
  const defaultLogo = brandMark.innerHTML;
  let selectedLogo = null;
  let savedLogo = null;

  function renderLogo(source, previewOnly = false) {
    const target = previewOnly ? logoPreview : brandMark;
    if (source) {
      target.innerHTML = "";
      const image = document.createElement("img");
      image.src = source;
      image.alt = "Logo perusahaan";
      image.className = "brand-logo";
      target.appendChild(image);
    } else if (previewOnly) {
      target.innerHTML = '<span style="font-size:10px;color:#94a3b8">Logo</span>';
    } else {
      target.innerHTML = defaultLogo;
    }
  }
  function openSettings() {
    nameInput.value = brandName.textContent;
    subtitleInput.value = brandSub.textContent;
    selectedLogo = savedLogo;
    renderLogo(selectedLogo, true);
    settingsStatus.textContent = "";
    settingsBackdrop.classList.add("open");
    nameInput.focus();
  }
  function closeSettings() { settingsBackdrop.classList.remove("open"); }

  try {
    const saved = JSON.parse(localStorage.getItem("kotaKitaNavbarSettings") || "null");
    if (saved) {
      if (typeof saved.name === "string" && saved.name) brandName.textContent = saved.name;
      if (typeof saved.subtitle === "string") brandSub.textContent = saved.subtitle;
      if (typeof saved.logo === "string" && saved.logo.startsWith("data:image/")) {
        savedLogo = saved.logo;
        renderLogo(savedLogo);
      }
    }
  } catch (error) { console.warn("Pengaturan navbar tidak dapat dibaca:", error); }

  document.getElementById("open-settings").addEventListener("click", openSettings);
  document.getElementById("close-settings").addEventListener("click", closeSettings);
  document.getElementById("cancel-settings").addEventListener("click", closeSettings);
  settingsBackdrop.addEventListener("click", event => { if (event.target === settingsBackdrop) closeSettings(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && settingsBackdrop.classList.contains("open")) closeSettings(); });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      settingsStatus.textContent = "Format file harus PNG, JPG, atau JPEG.";
      fileInput.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      settingsStatus.textContent = "Ukuran logo maksimal 2 MB.";
      fileInput.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { selectedLogo = reader.result; renderLogo(selectedLogo, true); settingsStatus.textContent = "Logo siap digunakan. Tekan Simpan perubahan."; };
    reader.onerror = () => { settingsStatus.textContent = "Gagal membaca file gambar."; };
    reader.readAsDataURL(file);
  });
  document.getElementById("remove-logo").addEventListener("click", () => {
    selectedLogo = null;
    fileInput.value = "";
    renderLogo(null, true);
    settingsStatus.textContent = "Logo akan dikembalikan ke ikon bawaan setelah disimpan.";
  });
  document.getElementById("save-settings").addEventListener("click", () => {
    const name = nameInput.value.trim();
    const subtitle = subtitleInput.value.trim();
    if (!name) { settingsStatus.textContent = "Nama perusahaan tidak boleh kosong."; nameInput.focus(); return; }
    try {
      localStorage.setItem("kotaKitaNavbarSettings", JSON.stringify({ name, subtitle, logo: selectedLogo }));
      brandName.textContent = name;
      brandSub.textContent = subtitle;
      savedLogo = selectedLogo;
      renderLogo(savedLogo);
      settingsStatus.textContent = "Pengaturan berhasil disimpan.";
      setTimeout(closeSettings, 550);
    } catch (error) { settingsStatus.textContent = "Penyimpanan gagal. Coba gunakan gambar yang lebih kecil."; }
  });

  document.querySelectorAll(".nav-item[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelector(".nav-item.active")?.classList.remove("active");
      document.querySelector(".nav-item[aria-current='page']")?.removeAttribute("aria-current");
      button.classList.add("active");
      button.setAttribute("aria-current", "page");
      const page = button.dataset.page;
      document.getElementById("page-title").textContent = page;
      document.getElementById("page-desc").textContent = descriptions[page];
    });
  });
