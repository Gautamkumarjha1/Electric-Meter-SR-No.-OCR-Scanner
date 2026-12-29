/* ==================== CONSTANTS & APP STATE ==================== */
const API_BASE = "http://127.0.0.1:8000";
const ADMIN_ID = "ADMIN001";
const ADMIN_PASSWORD = "Admin@123";
const REMEMBER_KEY = "sbpdclRememberedLogin";

let currentUser = null;
let pendingProfilePhoto = "";
let sbpdclMeterIndex = new Map();
let sbpdclMeterDatabaseName = "";
let sbpdclQrScanner = null;
let sbpdclOcrImageFile = null;
let backendOnline = false;

/* Helper to escape HTML safely */
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, function (c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c];
  });
}

async function apiFetch(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal
    });
    backendOnline = true;
    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await res.json()
      : await res.text();
    if (!res.ok) {
      const detail =
        typeof data === "object" && data?.detail
          ? typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail)
          : `Request failed (${res.status})`;
      throw new Error(detail);
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError" || err instanceof TypeError) {
      backendOnline = false;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeUserRecord(raw, fallbackUserid = "") {
  if (!raw) return null;
  return {
    name: raw.name || raw.full_name || "Administrator",
    userid: raw.user_id || raw.userid || fallbackUserid,
    email: raw.email || "",
    mobile: raw.mobile || "",
    designation: raw.designation || "Administrator",
    role: raw.role || "admin",
    photo: raw.photo || raw.photo_url || ""
  };
}

/* ==================== DEVELOPER MODAL ==================== */
function openDeveloperModal() {
  closeProfileMenu();
  developerModal?.classList.add("show");
}

function closeDeveloperModal(e) {
  if (!e || e.target === developerModal) {
    developerModal?.classList.remove("show");
  }
}

/* ==================== AUTHENTICATION (LOGIN / SIGNUP) ==================== */
function getUsers() {
  return JSON.parse(localStorage.getItem("sbpdclAdmins") || "[]");
}

function showLogin() {
  loginForm.style.display = "block";
  signupForm.style.display = "none";
  loginTab.classList.add("active");
  signupTab.classList.remove("active");
}

function showSignup() {
  loginForm.style.display = "none";
  signupForm.style.display = "block";
  signupTab.classList.add("active");
  loginTab.classList.remove("active");
}

function togglePassword(id, el) {
  const input = document.getElementById(id);
  input.type = input.type === "password" ? "text" : "password";
  el.innerText = input.type === "password" ? "SHOW" : "HIDE";
}

async function signup() {
  const name = fullname.value.trim();
  const uid = newUserid.value.trim();
  const em = email.value.trim();
  const mob = mobile.value.trim();
  const pw = newPassword.value;
  const cf = confirmPassword.value;
  const msg = signupMessage;

  if (!name || !uid || !em || !mob || !pw || !cf) {
    msg.style.color = "#dc2626";
    msg.innerText = "Please fill all fields.";
    return;
  }
  if (!/^[A-Za-z0-9_-]{4,30}$/.test(uid)) {
    msg.style.color = "#dc2626";
    msg.innerText = "User ID must contain 4-30 valid characters.";
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
    msg.style.color = "#dc2626";
    msg.innerText = "Enter a valid email address.";
    return;
  }
  if (!/^[6-9]\d{9}$/.test(mob)) {
    msg.style.color = "#dc2626";
    msg.innerText = "Enter a valid 10-digit Indian mobile number.";
    return;
  }
  if (pw.length < 8) {
    msg.style.color = "#dc2626";
    msg.innerText = "Password must contain at least 8 characters.";
    return;
  }
  if (pw !== cf) {
    msg.style.color = "#dc2626";
    msg.innerText = "Passwords do not match.";
    return;
  }

  try {
    await apiFetch("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullname: name,
        userid: uid,
        email: em,
        mobile: mob,
        password: pw
      })
    });
    msg.style.color = "#7c3aed";
    msg.innerText = "Account created in database!";
    setTimeout(() => {
      showLogin();
      document.getElementById("userid").value = uid;
    }, 900);
    return;
  } catch (err) {
    if (backendOnline) {
      msg.style.color = "#dc2626";
      msg.innerText = err.message || "Registration failed.";
      return;
    }
  }

  const users = getUsers();
  const exists = users.some(
    (u) =>
      u.userid.toLowerCase() === uid.toLowerCase() ||
      u.email.toLowerCase() === em.toLowerCase()
  );
  if (exists || uid.toLowerCase() === ADMIN_ID.toLowerCase()) {
    msg.style.color = "#dc2626";
    msg.innerText = "User ID or Email already exists.";
    return;
  }
  users.push({ name, userid: uid, email: em, mobile: mob, password: pw });
  localStorage.setItem("sbpdclAdmins", JSON.stringify(users));
  msg.style.color = "#7c3aed";
  msg.innerText = "Account created locally (backend offline).";
  setTimeout(() => {
    showLogin();
    document.getElementById("userid").value = uid;
  }, 900);
}

function restoreRememberedCredentials() {
  const saved = localStorage.getItem(REMEMBER_KEY);
  if (!saved) return;
  try {
    const creds = JSON.parse(saved);
    userid.value = creds.userid || "";
    password.value = creds.password || "";
    rememberMe.checked = true;
  } catch {
    localStorage.removeItem(REMEMBER_KEY);
  }
}

function saveRememberedCredentials(u, p) {
  if (rememberMe.checked) {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify({ userid: u, password: p }));
  } else {
    localStorage.removeItem(REMEMBER_KEY);
  }
}

async function login() {
  const u = userid.value.trim();
  const p = password.value;
  const msg = loginMessage;

  if (!u || !p) {
    msg.style.color = "#dc2626";
    msg.innerText = "Enter User ID and Password.";
    return;
  }

  msg.style.color = "#6b588c";
  msg.innerText = "Signing in...";

  try {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userid: u, password: p })
    });
    currentUser = normalizeUserRecord(data, u);
    msg.innerText = "";
    saveRememberedCredentials(u, p);
    openDashboard();
    return;
  } catch (err) {
    if (backendOnline) {
      msg.style.color = "#dc2626";
      msg.innerText = err.message || "Invalid User ID or Password.";
      return;
    }
  }

  let user = null;
  const adminPw = localStorage.getItem("sbpdclAdminPassword") || ADMIN_PASSWORD;
  if (u === ADMIN_ID && p === adminPw) {
    const savedProfile = JSON.parse(localStorage.getItem("sbpdclAdminProfile") || "{}");
    user = normalizeUserRecord(
      { name: "Administrator", userid: ADMIN_ID, ...savedProfile },
      ADMIN_ID
    );
  } else {
    const localUser = getUsers().find(
      (x) => x.userid.toLowerCase() === u.toLowerCase() && x.password === p
    );
    if (localUser) user = normalizeUserRecord(localUser, localUser.userid);
  }

  if (!user) {
    msg.style.color = "#dc2626";
    msg.innerText = "Backend unreachable and local credentials did not match.";
    return;
  }

  currentUser = user;
  msg.innerText = "";
  recordSecurityActivity("Login successful (offline)");
  saveRememberedCredentials(u, p);
  openDashboard();
}

function logout() {
  closeProfileMenu();
  currentUser = null;
  dashboard.style.display = "none";
  loginPage.style.display = "flex";
  userid.value = "";
  password.value = "";
  showLogin();
}

function forgotPassword(e) {
  e.preventDefault();
  alert("Please contact the system administrator.");
}

/* ==================== HOME (DASHBOARD) & NAVIGATION ==================== */
function openDashboard() {
  loginPage.style.display = "none";
  dashboard.style.display = "block";
  profileName.innerText = currentUser.name;
  welcomeName.textContent = "Welcome, " + currentUser.name + "!";
  refreshProfileView();
  closeProfileMenu();
  closeProfileModal();
  updateDate();
  updateDashboardStats();
  updateScannerDatabaseStatus();
}

function updateDate() {
  const formatted = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
  currentDate.innerHTML =
    '<span class="ui-ico ui-ico-sm" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10z"/></svg></span> ' +
    esc(formatted);
}

async function updateDashboardStats() {
  let history = [];
  try {
    history = JSON.parse(localStorage.getItem("sbpdclScannerHistory") || "[]");
  } catch {
    history = [];
  }

  let totalMetersCount = sbpdclMeterIndex.size;
  let totalConsumersCount = 0;
  let totalInspectionsCount = history.length;
  let pendingInspectionsCount = history.filter((h) => h.outcome !== "Verified").length;
  let apiSucceeded = false;

  try {
    const stats = await apiFetch("/dashboard/summary");
    apiSucceeded = true;
    if (typeof stats.total_meters === "number") totalMetersCount = stats.total_meters;
    if (typeof stats.total_consumers === "number") totalConsumersCount = stats.total_consumers;
    if (typeof stats.total_inspections === "number") totalInspectionsCount = stats.total_inspections;
    if (typeof stats.pending_inspections === "number") pendingInspectionsCount = stats.pending_inspections;
    if (Array.isArray(stats.recent_inspections) && stats.recent_inspections.length) {
      history = stats.recent_inspections.map((r) => ({
        consumer_name: r.consumer_name,
        serial: r.meter_no || r.serial,
        section: r.section,
        date: r.date || r.created_at,
        outcome: r.outcome || r.status
      }));
    }
  } catch {
    const prevMeters = Number(document.getElementById("totalMeters")?.dataset.lastValue || 0);
    const prevConsumers = Number(document.getElementById("totalConsumers")?.dataset.lastValue || 0);
    totalMetersCount = prevMeters;
    totalConsumersCount = prevConsumers;
    if (typeof friendlyDbDot !== "undefined" && friendlyDbText) {
      friendlyDbDot.style.color = "#dc2626";
      friendlyDbText.textContent = "Backend error (check uvicorn logs)";
    }
  }

  const metersEl = document.getElementById("totalMeters");
  const consumersEl = document.getElementById("totalConsumers");
  metersEl.innerText = totalMetersCount.toLocaleString("en-IN");
  consumersEl.innerText = totalConsumersCount.toLocaleString("en-IN");
  if (apiSucceeded) {
    metersEl.dataset.lastValue = String(totalMetersCount);
    consumersEl.dataset.lastValue = String(totalConsumersCount);
  }

  document.getElementById("totalInspections").innerText = totalInspectionsCount.toLocaleString("en-IN");
  document.getElementById("pendingInspections").innerText = pendingInspectionsCount.toLocaleString("en-IN");

  const tableBody = document.getElementById("inspectionTable");
  if (!history.length) {
    tableBody.innerHTML =
      '<tr><td colspan="5" style="text-align:center;color:#6b588c;">No inspection records available yet.</td></tr>';
    return;
  }

  tableBody.innerHTML = history
    .slice(-10)
    .reverse()
    .map((item) => {
      const key = normalizeMeterNumber(item.serial);
      const match = sbpdclMeterIndex.get(key)?.[0] || {};
      return `
        <tr>
          <td>${esc(item.consumer_name || match.CONSUMER_NAME || "—")}</td>
          <td>${esc(item.serial || "—")}</td>
          <td>${esc(item.section || match.SECTION || "—")}</td>
          <td>${esc(item.date || "—")}</td>
          <td>${esc(item.outcome || "Pending")}</td>
        </tr>`;
    })
    .join("");
}

function showPage(pageId, label) {
  const pages = [
    "dashboardContent",
    "aboutUsPage",
    "contactPage",
    "contactInfoPage",
    "securityPage",
    "meterScannerPage"
  ];
  pages.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = id === pageId ? "block" : "none";
  });

  document.querySelectorAll(".horizontal-navbar a").forEach((a) => {
    a.classList.toggle("active", a.textContent.trim() === label);
  });
}

function showDashboardPage() {
  showPage("dashboardContent", "Home");
  updateDashboardStats();
}

function showAboutUsPage() {
  showPage("aboutUsPage", "About Us");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showContactPage() {
  showPage("contactPage", "Complain");
  if (currentUser) {
    contactFullName.value = currentUser.name || "";
    contactUserId.value = currentUser.userid || "";
    contactEmail.value = currentUser.email || "";
    contactMobile.value = currentUser.mobile || "";
  }
  renderContactHistory();
}

function showContactInfoPage() {
  showPage("contactInfoPage", "Contact");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showSecurityPage() {
  showPage("securityPage", "Security & Privacy");
  renderSecurityPage();
}

function showMeterScannerPage() {
  showPage("meterScannerPage", "Meter Scanner");
  updateScannerDatabaseStatus();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function selectMenu(el) {
  document.querySelectorAll(".horizontal-navbar a").forEach((a) => a.classList.remove("active"));
  el.classList.add("active");
  if (el.textContent.trim() === "Home") {
    showDashboardPage();
  }
}

/* ==================== SECURITY & PRIVACY ACTIVITY ==================== */
async function renderSecurityPage() {
  if (!currentUser) return;
  let activities = [];
  try {
    const rows = await apiFetch(
      `/users/${encodeURIComponent(currentUser.userid)}/security-activity`
    );
    if (Array.isArray(rows)) {
      activities = rows.map((r) => ({
        activity: r.activity,
        date: r.created_at || r.date || "",
        status: r.status || "Recorded"
      }));
    }
  } catch {
    activities = getSecurityActivity()
      .filter((i) => i.userId === currentUser.userid)
      .reverse();
  }

  securityActivityBody.innerHTML = activities.length
    ? activities
        .map(
          (i) => `
          <tr>
            <td>${esc(i.activity)}</td>
            <td>${esc(i.date)}</td>
            <td><span class="security-success-badge">${esc(i.status || "Recorded locally")}</span></td>
          </tr>`
        )
        .join("")
    : '<tr><td colspan="3" class="security-empty">No security activity recorded yet.</td></tr>';
}

function getSecurityActivity() {
  try {
    const items = JSON.parse(localStorage.getItem("sbpdclSecurityActivity") || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function recordSecurityActivity(activity) {
  if (!currentUser) return;
  try {
    const items = getSecurityActivity();
    items.push({
      userId: currentUser.userid,
      activity,
      date: new Date().toLocaleString("en-IN"),
      status: "Successful"
    });
    localStorage.setItem("sbpdclSecurityActivity", JSON.stringify(items.slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

/* ==================== PROFILE MENU & MODALS ==================== */
function toggleProfileMenu(e) {
  e.stopPropagation();
  const isOpen = profileDropdown.classList.toggle("show");
  profileTrigger.setAttribute("aria-expanded", String(isOpen));
}

function closeProfileMenu() {
  profileDropdown?.classList.remove("show");
  profileTrigger?.setAttribute("aria-expanded", "false");
}

function profileAction(action) {
  closeProfileMenu();
  if (action === "My Profile") {
    refreshProfileView();
    profileModal.classList.add("show");
    return;
  }
  if (action === "Edit Profile") {
    openEditProfile();
    return;
  }
  if (action === "Change Password") {
    openChangePasswordModal();
    return;
  }
  if (action === "Complain" || action === "Contact Us") {
    showContactPage();
    return;
  }
  if (action === "Contact") {
    showContactInfoPage();
    return;
  }
  if (action === "Security & Privacy") {
    showSecurityPage();
    return;
  }
  alert("This option will be available soon.");
}

function refreshProfileView() {
  if (!currentUser) return;
  const init = currentUser.name.charAt(0).toUpperCase();
  profileInitial.innerText = init;
  modalProfileInitial.innerText = init;
  modalProfileName.innerText = currentUser.name;
  modalProfileUserId.innerText = currentUser.userid || "Not provided";
  modalProfileEmail.innerText = currentUser.email || "Not provided";
  modalProfileMobile.innerText = currentUser.mobile ? "+91 " + currentUser.mobile : "Not provided";
  modalProfileDesignation.innerText = currentUser.designation || "Not provided";
  applyProfilePhoto(currentUser.photo || "");
}

function applyProfilePhoto(photo) {
  const fallback = currentUser ? currentUser.name.charAt(0).toUpperCase() : "A";
  if (photo) {
    const imgHtml = '<img src="' + esc(photo) + '" alt="Profile">';
    profileInitial.innerHTML = imgHtml;
    modalProfileInitial.innerHTML = imgHtml;
  } else {
    profileInitial.textContent = fallback;
    modalProfileInitial.textContent = fallback;
  }
}

function openEditProfile() {
  if (!currentUser) return;
  editFullName.value = currentUser.name || "";
  editEmail.value = currentUser.email || "";
  editMobile.value = currentUser.mobile || "";
  editDesignation.value = currentUser.designation || "";
  editProfileMessage.textContent = "";
  pendingProfilePhoto = currentUser.photo || "";
  showEditPhotoPreview(pendingProfilePhoto);
  profileModal.classList.remove("show");
  editProfileModal.classList.add("show");
}

function showEditPhotoPreview(photo) {
  if (photo) {
    editPhotoPreview.src = photo;
    editPhotoPreview.style.display = "block";
    editPhotoInitial.style.display = "none";
  } else {
    editPhotoPreview.style.display = "none";
    editPhotoInitial.style.display = "grid";
    editPhotoInitial.textContent = currentUser
      ? currentUser.name.charAt(0).toUpperCase()
      : "A";
  }
}

profilePhotoInput.addEventListener("change", function () {
  const file = this.files?.[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    alert("Please select a JPG, PNG or WEBP image.");
    this.value = "";
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    alert("Profile photo must be 2 MB or smaller.");
    this.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    pendingProfilePhoto = e.target.result;
    showEditPhotoPreview(pendingProfilePhoto);
  };
  reader.readAsDataURL(file);
});

async function saveProfileChanges() {
  const name = editFullName.value.trim();
  const em = editEmail.value.trim();
  const mob = editMobile.value.trim();
  const des = editDesignation.value.trim();
  const msg = editProfileMessage;

  if (!name || !em || !mob || !des) {
    msg.style.color = "#dc2626";
    msg.textContent = "Please complete all fields.";
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
    msg.style.color = "#dc2626";
    msg.textContent = "Enter a valid email address.";
    return;
  }
  if (!/^[6-9]\d{9}$/.test(mob)) {
    msg.style.color = "#dc2626";
    msg.textContent = "Enter a valid 10-digit Indian mobile number.";
    return;
  }

  try {
    const updated = await apiFetch(
      `/users/${encodeURIComponent(currentUser.userid)}/profile`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email: em,
          mobile: mob,
          designation: des,
          photo: pendingProfilePhoto
        })
      }
    );
    currentUser = normalizeUserRecord(updated, currentUser.userid);
    profileName.textContent = currentUser.name;
    welcomeName.textContent = "Welcome, " + currentUser.name + "!";
    refreshProfileView();
    renderSecurityPage();
    msg.style.color = "#7c3aed";
    msg.textContent = "Profile updated in database!";
    setTimeout(() => closeEditProfileModal(), 900);
    return;
  } catch (err) {
    if (backendOnline) {
      msg.style.color = "#dc2626";
      msg.textContent = err.message || "Could not update profile.";
      return;
    }
  }

  currentUser = {
    ...currentUser,
    name,
    email: em,
    mobile: mob,
    designation: des,
    photo: pendingProfilePhoto
  };
  recordSecurityActivity("Profile updated (offline)");
  profileName.textContent = name;
  welcomeName.textContent = "Welcome, " + name + "!";
  refreshProfileView();
  msg.style.color = "#7c3aed";
  msg.textContent = "Profile updated locally.";
  setTimeout(() => closeEditProfileModal(), 900);
}

function closeEditProfileModal(e) {
  if (!e || e.target === editProfileModal) {
    editProfileModal.classList.remove("show");
  }
}

function closeProfileModal(e) {
  if (!e || e.target === profileModal) {
    profileModal.classList.remove("show");
  }
}

/* ==================== CHANGE PASSWORD MODAL ==================== */
function openChangePasswordModal() {
  ["currentPassword", "newChangePassword", "confirmChangePassword"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  changePasswordMessage.textContent = "";
  updatePasswordStrength();
  changePasswordModal.classList.add("show");
  setTimeout(() => currentPassword.focus(), 50);
}

function closeChangePasswordModal(e) {
  if (!e || e.target === changePasswordModal) {
    changePasswordModal.classList.remove("show");
  }
}

function toggleChangePasswordVisibility(id, btn) {
  const input = document.getElementById(id);
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  btn.innerHTML = show
    ? '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27z"/></svg>'
    : '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c-7 0-10 7-10 7s3 7 10 7 10-7 10-7-3-7-10-7zm0 11a4 4 0 1 1 4-4 4 4 0 0 1-4 4z"/></svg>';
}

function getPasswordRules(pw) {
  return {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /\d/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw)
  };
}

function updatePasswordStrength() {
  const pw = newChangePassword.value;
  const rules = getPasswordRules(pw);

  [
    ["pwRuleLength", rules.length],
    ["pwRuleUpper", rules.upper],
    ["pwRuleLower", rules.lower],
    ["pwRuleNumber", rules.number],
    ["pwRuleSpecial", rules.special]
  ].forEach(([id, ok]) => {
    const el = document.getElementById(id);
    el.classList.toggle("met", ok);
    el.textContent = (ok ? "✓ " : "○ ") + el.textContent.replace(/^[✓○]\s*/, "");
  });

  const score = Object.values(rules).filter(Boolean).length;
  const levels = [
    ["Not entered", "0%", "#dc2626"],
    ["Very Weak", "20%", "#dc2626"],
    ["Weak", "40%", "#e58b36"],
    ["Fair", "60%", "#c4b5fd"],
    ["Good", "80%", "#a78bfa"],
    ["Strong", "100%", "#7c3aed"]
  ];
  const lv = levels[pw ? score : 0];
  passwordStrengthBar.style.width = lv[1];
  passwordStrengthBar.style.background = lv[2];
  passwordStrengthText.textContent = lv[0];
}

newChangePassword.addEventListener("input", updatePasswordStrength);

async function updateAccountPassword() {
  const cur = currentPassword.value;
  const nw = newChangePassword.value;
  const cf = confirmChangePassword.value;
  const msg = changePasswordMessage;

  const err = (text) => {
    msg.style.color = "#dc2626";
    msg.textContent = text;
  };

  if (!cur || !nw || !cf) return err("Please fill in all password fields.");
  if (nw === cur) return err("New password must be different from the current password.");
  if (!Object.values(getPasswordRules(nw)).every(Boolean)) {
    return err("Your new password does not meet all the requirements.");
  }
  if (nw !== cf) return err("New password and confirmation do not match.");

  try {
    await apiFetch(
      `/users/${encodeURIComponent(currentUser.userid)}/change-password`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: cur, new_password: nw })
      }
    );
    localStorage.removeItem(REMEMBER_KEY);
    rememberMe.checked = false;
    renderSecurityPage();
    msg.style.color = "#7c3aed";
    msg.textContent = "Password updated in database!";
    setTimeout(() => {
      closeChangePasswordModal();
      ["currentPassword", "newChangePassword", "confirmChangePassword"].forEach((id) => {
        document.getElementById(id).value = "";
      });
      updatePasswordStrength();
    }, 1000);
    return;
  } catch (errApi) {
    if (backendOnline) {
      return err(errApi.message || "Unable to update password.");
    }
  }

  err("Backend server is offline. Start FastAPI to update password.");
}

/* Global Click & Escape Key Handlers */
document.addEventListener("click", (e) => {
  const wrap = document.querySelector(".profile-menu-wrap");
  if (wrap && !wrap.contains(e.target)) {
    closeProfileMenu();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeProfileMenu();
    closeProfileModal();
    closeEditProfileModal();
    closeChangePasswordModal();
    closeDeveloperModal();
  }
});

/* ==================== COMPLAIN (CONTACT US) ==================== */
function getContactRequests() {
  try {
    return JSON.parse(localStorage.getItem("sbpdclContactRequests") || "[]");
  } catch {
    return [];
  }
}

async function renderContactHistory() {
  let reqs = [];
  try {
    const q = currentUser ? `?user_id=${encodeURIComponent(currentUser.userid)}` : "";
    const rows = await apiFetch(`/complaints${q}`);
    if (Array.isArray(rows)) {
      reqs = rows.map((r) => ({
        id: r.reference_id || r.id,
        subject: r.subject,
        department: r.department,
        date: r.date || "",
        priority: r.priority,
        status: r.status || "Submitted"
      }));
    }
  } catch {
    reqs = getContactRequests().filter(
      (i) => !currentUser || i.userId === currentUser.userid
    );
  }

  contactHistoryBody.innerHTML = reqs.length
    ? reqs
        .slice()
        .reverse()
        .map(
          (i) => `
          <tr>
            <td>${esc(i.id)}</td>
            <td>${esc(i.subject)}</td>
            <td>${esc(i.department)}</td>
            <td>${esc(i.date)}</td>
            <td>${esc(i.priority)}</td>
            <td><span class="contact-status">${esc(i.status || "Submitted")}</span></td>
          </tr>`
        )
        .join("")
    : '<tr><td colspan="6" class="contact-empty">No complaints submitted yet.</td></tr>';
}

async function submitContactMessage(e) {
  e.preventDefault();
  const att = contactAttachment.files[0];

  if (!currentUser) {
    contactFormMessage.style.color = "#dc2626";
    contactFormMessage.textContent = "Please log in before submitting a complaint.";
    return;
  }
  if (att && att.size > 1024 * 1024) {
    contactFormMessage.style.color = "#dc2626";
    contactFormMessage.textContent = "Attachment must be 1 MB or smaller.";
    return;
  }

  const subject = contactSubject.value.trim();
  const department = contactDepartment.value;
  const priority = contactPriority.value;
  const message = contactMessage.value.trim();

  if (!subject || !department || !message) {
    contactFormMessage.style.color = "#dc2626";
    contactFormMessage.textContent = "Please complete the subject, department and message fields.";
    return;
  }

  const formData = new FormData();
  formData.append("user_id", currentUser.userid);
  formData.append("name", currentUser.name || "");
  formData.append("email", currentUser.email || "");
  formData.append("mobile", currentUser.mobile || "");
  formData.append("subject", subject);
  formData.append("department", department);
  formData.append("priority", priority);
  formData.append("message", message);
  if (att) formData.append("attachment", att);

  try {
    const created = await apiFetch("/complaints", {
      method: "POST",
      body: formData
    });
    contactForm.reset();
    contactFormMessage.style.color = "#7c3aed";
    contactFormMessage.textContent =
      "Complaint submitted. Reference ID: " + (created.reference_id || created.id);
    renderContactHistory();
    return;
  } catch (err) {
    if (backendOnline) {
      contactFormMessage.style.color = "#dc2626";
      contactFormMessage.textContent = err.message || "Could not submit complaint.";
      return;
    }
  }

  const req = {
    id: "CMP-" + Date.now().toString().slice(-8),
    userId: currentUser.userid,
    subject,
    department,
    priority,
    date: new Date().toLocaleDateString("en-IN"),
    status: "Submitted (offline)"
  };
  const all = getContactRequests();
  all.push(req);
  localStorage.setItem("sbpdclContactRequests", JSON.stringify(all));
  contactForm.reset();
  contactFormMessage.style.color = "#7c3aed";
  contactFormMessage.textContent = "Saved locally (backend offline): " + req.id;
  renderContactHistory();
}

/* ==================== METER SCANNER (QR / OCR / MANUAL) ==================== */
function switchScannerMode(mode) {
  ["qr", "ocr", "manual"].forEach((name) => {
    const cap = name[0].toUpperCase() + name.slice(1);
    const panel = document.getElementById("friendly" + cap + "Panel");
    const tab = document.getElementById("mode" + cap + "Tab");
    if (panel) panel.style.display = name === mode ? "block" : "none";
    if (tab) {
      tab.classList.toggle("active", name === mode);
      tab.setAttribute("aria-selected", String(name === mode));
    }
  });

  if (mode === "manual") {
    friendlyManualInput.value = meterSerialInput.value;
    friendlyManualInput.focus();
  }
}

function normalizeMeterNumber(v) {
  return String(v ?? "").trim().replace(/\s+/g, "").toUpperCase();
}

function loadScannerLibrary(url) {
  return new Promise((resolve, reject) => {
    const existing = Array.from(document.scripts).find((s) => s.src === url);
    if (existing) {
      if (existing.dataset.loaded === "true") return resolve();
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => reject(new Error("Could not load required library."));
    document.head.appendChild(script);
  });
}

async function startMeterQrScanner() {
  startQrButton.disabled = true;
  try {
    await loadScannerLibrary("https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js");
    if (!window.Html5Qrcode) throw new Error("QR scanner library is unavailable.");
    if (!sbpdclQrScanner) sbpdclQrScanner = new Html5Qrcode("qrReader");

    const cams = await Html5Qrcode.getCameras();
    if (!cams?.length) throw new Error("No camera found.");
    const preferred = cams.find((c) => /back|rear|environment/i.test(c.label)) || cams[0];

    await sbpdclQrScanner.start(
      preferred.id,
      { fps: 10, qrbox: { width: 230, height: 180 }, aspectRatio: 1.0 },
      (text) => {
        const val = extractMeterCandidate(text);
        meterSerialInput.value = val;
        friendlyManualInput.value = val;
        meterVerificationResult.innerHTML =
          '<div class="verification-empty"><b>QR code detected</b><small>Review the extracted value, then click Verify Meter.</small></div>';
        stopMeterQrScanner();
        recordScannerActivity(val, "QR", "Scanned");
      },
      () => {}
    );
    stopQrButton.disabled = false;
  } catch (e) {
    alert(e.message || "Unable to start the camera.");
  } finally {
    startQrButton.disabled = false;
  }
}

async function stopMeterQrScanner() {
  if (sbpdclQrScanner) {
    try {
      if (sbpdclQrScanner.isScanning) await sbpdclQrScanner.stop();
      sbpdclQrScanner.clear();
    } catch {
      // Ignore cleanup errors
    }
    sbpdclQrScanner = null;
  }
  stopQrButton.disabled = true;
  if (!qrReader.querySelector("video")) {
    qrReader.innerHTML =
      '<div class="qr-placeholder"><svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm12 2h2v4h-2v-4zm4-2h2v8h-2v-8zm-6 6h4v2h-4v-2z"/></svg><b>Camera is not running</b><small>Select “Start Camera” when you are ready to scan.</small></div>';
  }
}

function extractMeterCandidate(payload) {
  const raw = String(payload || "").trim();
  try {
    const p = JSON.parse(raw);
    const v =
      p.METER_NO ?? p.meter_no ?? p.meterNo ?? p.serialNumber ?? p.serial_number ?? p.SR_NO;
    if (v != null) return String(v).trim();
  } catch {
    // Plain text QR code
  }
  return raw;
}

meterQrImage.addEventListener("change", async function () {
  const file = this.files?.[0];
  if (!file) return;
  try {
    await loadScannerLibrary("https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js");
    const reader = new Html5Qrcode("qrReader");
    const decoded = await reader.scanFile(file, true);
    const val = extractMeterCandidate(decoded);
    meterSerialInput.value = val;
    friendlyManualInput.value = val;
    meterVerificationResult.innerHTML =
      '<div class="verification-empty"><b>QR code detected from image</b><small>Review the value and click Verify Meter.</small></div>';
    reader.clear();
    recordScannerActivity(val, "QR image", "Scanned");
  } catch {
    alert("Could not read a QR code from this image.");
  }
});

meterOcrImage.addEventListener("change", function () {
  sbpdclOcrImageFile = this.files?.[0] || null;
  runOcrButton.disabled = !sbpdclOcrImageFile;
  ocrStatus.textContent = sbpdclOcrImageFile
    ? "Image selected: " + sbpdclOcrImageFile.name + ". Click Extract Serial Number."
    : "OCR is ready. Select an image to extract text.";
});

async function runMeterOcr() {
  if (!sbpdclOcrImageFile) return;
  runOcrButton.disabled = true;
  ocrProgress.style.display = "block";
  ocrStatus.textContent = "Loading OCR engine...";
  try {
    await loadScannerLibrary("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
    if (!window.Tesseract) throw new Error("OCR engine could not be loaded.");

    const res = await Tesseract.recognize(sbpdclOcrImageFile, "eng", {
      logger: (m) => {
        if (m.status) {
          ocrStatus.textContent =
            m.status.replace(/-/g, " ") +
            (m.progress !== undefined ? " (" + Math.round(m.progress * 100) + "%)" : "");
        }
        if (m.progress !== undefined) {
          ocrProgressBar.style.width = Math.round(m.progress * 100) + "%";
        }
      }
    });

    const text = res.data.text || "";
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const candidate =
      lines.sort(
        (a, b) => b.replace(/[^a-z0-9]/gi, "").length - a.replace(/[^a-z0-9]/gi, "").length
      )[0] || text.trim();
    const cleaned = candidate.replace(/\s+/g, "").replace(/[^a-z0-9-]/gi, "");

    meterSerialInput.value = cleaned;
    friendlyManualInput.value = cleaned;
    ocrStatus.textContent =
      "OCR completed. Review and correct the candidate serial number before verification.";
    recordScannerActivity(cleaned, "OCR", "Extracted");
  } catch (e) {
    ocrStatus.textContent = e.message || "OCR failed. Try a clearer image.";
  } finally {
    runOcrButton.disabled = false;
  }
}

async function updateScannerDatabaseStatus() {
  try {
    const stats = await apiFetch("/dashboard/summary");
    const count = stats.total_meters ?? 0;
    friendlyDbDot.style.color = count > 0 ? "#7c3aed" : "#e6a23c";
    friendlyDbText.textContent =
      count > 0 ? `DB connected (${count.toLocaleString("en-IN")} meters)` : "DB connected (0 meters)";
    return;
  } catch {
    const loaded = sbpdclMeterIndex.size > 0;
    friendlyDbDot.style.color = loaded ? "#7c3aed" : "#dc2626";
    friendlyDbText.textContent = loaded ? "Local DB loaded" : "Backend offline";
  }
}

async function verifyMeterSerial() {
  const entered = meterSerialInput.value.trim();
  const key = normalizeMeterNumber(entered);

  if (!key) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner not-found">Enter or scan a meter serial number first.</div>';
    return;
  }

  try {
    const query = new URLSearchParams({
      meter_no: key,
      method: "QR / OCR / Manual",
      user_id: currentUser?.userid || ""
    });
    const res = await apiFetch(`/meters/verify?${query.toString()}`);

    if (res.outcome === "Verified" && res.record) {
      const r = res.record;
      const fields = Object.entries(r).filter(
        ([, v]) => v != null && String(v).trim() !== ""
      );
      meterVerificationResult.innerHTML =
        '<div class="verification-banner found">METER VERIFIED — Exact match found in PostgreSQL.</div><div class="meter-detail-grid">' +
        fields
          .map(
            ([label, val]) =>
              '<div class="meter-detail"><small>' +
              esc(label.replace(/_/g, " ")) +
              "</small><strong>" +
              esc(val) +
              "</strong></div>"
          )
          .join("") +
        "</div>";
      recordScannerActivity(entered, "API", "Verified");
      return;
    }

    if (res.outcome === "Ambiguous") {
      meterVerificationResult.innerHTML =
        `<div class="verification-banner ambiguous">MULTIPLE RECORDS FOUND — ${res.match_count} rows match this meter number.</div>`;
      recordScannerActivity(entered, "API", "Ambiguous");
      return;
    }

    meterVerificationResult.innerHTML =
      '<div class="verification-banner not-found">METER NOT FOUND — No exact match exists in PostgreSQL.</div>';
    recordScannerActivity(entered, "API", "Not found");
    return;
  } catch (err) {
    if (backendOnline) {
      meterVerificationResult.innerHTML = `<div class="verification-banner not-found">${esc(err.message)}</div>`;
      return;
    }
  }

  if (!sbpdclMeterIndex.size) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner ambiguous">Backend is offline and no local database is loaded.</div>';
    return;
  }
  const matches = sbpdclMeterIndex.get(key) || [];
  if (!matches.length) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner not-found">METER NOT FOUND in local index.</div>';
    return;
  }
  const r = matches[0];
  meterVerificationResult.innerHTML =
    '<div class="verification-banner found">METER VERIFIED (local index).</div><div class="meter-detail-grid">' +
    Object.entries(r)
      .filter(([, v]) => v != null && String(v).trim() !== "")
      .map(
        ([k, v]) =>
          `<div class="meter-detail"><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`
      )
      .join("") +
    "</div>";
}

function recordScannerActivity(serial, method, outcome) {
  try {
    const history = JSON.parse(localStorage.getItem("sbpdclScannerHistory") || "[]");
    history.push({
      serial: String(serial || ""),
      method,
      date: new Date().toLocaleString("en-IN"),
      outcome
    });
    localStorage.setItem("sbpdclScannerHistory", JSON.stringify(history.slice(-100)));
    updateDashboardStats();
  } catch {
    // Ignore storage quota errors
  }
}

/* ==================== INIT ==================== */
restoreRememberedCredentials();

rememberMe.addEventListener("change", function () {
  if (!this.checked) localStorage.removeItem(REMEMBER_KEY);
});

password.addEventListener("keydown", (e) => {
  if (e.key === "Enter") login();
});