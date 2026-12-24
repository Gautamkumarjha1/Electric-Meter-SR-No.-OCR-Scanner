/* ==================== CONSTANTS & APP STATE ==================== */
const ADMIN_ID = "ADMIN001";
const ADMIN_PASSWORD = "Admin@123";
const REMEMBER_KEY = "sbpdclRememberedLogin";
const THEME_KEY = "sbpdclTheme";

let currentUser = null;
let pendingProfilePhoto = "";
let pendingDatabaseFile = null;
let pendingDatabaseValidation = null;
let databaseLastImportStats = null;
let databaseUploadHistory = [];
let sbpdclMeterIndex = new Map();
let sbpdclMeterDatabaseName = "";
let sbpdclQrScanner = null;
let sbpdclOcrImageFile = null;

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

function signup() {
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
  msg.innerText = "Account created successfully!";
  setTimeout(() => {
    showLogin();
    document.getElementById("userid").value = uid;
  }, 1000);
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

function login() {
  const u = userid.value.trim();
  const p = password.value;
  const msg = loginMessage;

  if (!u || !p) {
    msg.style.color = "#dc2626";
    msg.innerText = "Enter User ID and Password.";
    return;
  }

  let user = null;
  const adminPw = localStorage.getItem("sbpdclAdminPassword") || ADMIN_PASSWORD;

  if (u === ADMIN_ID && p === adminPw) {
    const savedProfile = JSON.parse(localStorage.getItem("sbpdclAdminProfile") || "{}");
    user = {
      name: "Administrator",
      userid: ADMIN_ID,
      email: "",
      mobile: "",
      designation: "",
      photo: "",
      ...savedProfile
    };
  } else {
    user = getUsers().find(
      (x) => x.userid.toLowerCase() === u.toLowerCase() && x.password === p
    );
  }

  if (!user) {
    msg.style.color = "#dc2626";
    msg.innerText = "Invalid User ID or Password.";
    return;
  }

  currentUser = user;
  recordSecurityActivity("Login successful");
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
  welcomeName.innerHTML =
    "Welcome, " +
    esc(currentUser.name) +
    '! <span class="ui-ico ui-ico-md" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 11V5a1.5 1.5 0 0 1 3 0v5h1V3.5a1.5 1.5 0 0 1 3 0V10h1V5.5a1.5 1.5 0 0 1 3 0V12h1V8.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-2.5A6.5 6.5 0 0 1 4 15.5V9.5a1.5 1.5 0 0 1 3 0V11z"/></svg></span>';
  refreshProfileView();
  closeProfileMenu();
  closeProfileModal();
  updateDate();
  updateDashboardStats();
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

/* Update Home stat cards and Recent Meter Inspections table */
function updateDashboardStats() {
  const totalMetersCount = sbpdclMeterIndex.size;

  const uniqueConsumers = new Set();
  for (const rows of sbpdclMeterIndex.values()) {
    for (const r of rows) {
      if (r.CA_NUMBER && String(r.CA_NUMBER).trim() !== "") {
        uniqueConsumers.add(String(r.CA_NUMBER).trim());
      }
    }
  }
  const totalConsumersCount = uniqueConsumers.size;

  let history = [];
  try {
    history = JSON.parse(localStorage.getItem("sbpdclScannerHistory") || "[]");
  } catch {
    history = [];
  }
  const totalInspectionsCount = history.length;
  const pendingInspectionsCount = history.filter(
    (h) => h.outcome !== "Verified"
  ).length;

  document.getElementById("totalMeters").innerText =
    totalMetersCount.toLocaleString("en-IN");
  document.getElementById("totalConsumers").innerText =
    totalConsumersCount.toLocaleString("en-IN");
  document.getElementById("totalInspections").innerText =
    totalInspectionsCount.toLocaleString("en-IN");
  document.getElementById("pendingInspections").innerText =
    pendingInspectionsCount.toLocaleString("en-IN");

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
          <td>${esc(match.CONSUMER_NAME || "—")}</td>
          <td>${esc(item.serial || "—")}</td>
          <td>${esc(match.SECTION || "—")}</td>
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
    "meterScannerPage",
    "uploadDatabasePage"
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

function showUploadDatabasePage() {
  showPage("uploadDatabasePage", "Upload Database");
  renderDatabaseOverview();
  renderDatabaseUploadHistory();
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
function renderSecurityPage() {
  if (!currentUser) return;
  const activities = getSecurityActivity()
    .filter((i) => i.userId === currentUser.userid)
    .reverse();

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
    : '<tr><td colspan="3" class="security-empty">No security activity recorded in this browser yet.</td></tr>';
}

function getSecurityActivity() {
  try {
    const items = JSON.parse(localStorage.getItem("sbpdclSecurityActivity") || "[]");
    if (!Array.isArray(items)) return [];

    const counts = {};
    const keep = [];
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.activity === "Login successful") {
        const key = it.userId || "";
        counts[key] = counts[key] || 0;
        if (counts[key] >= 2) continue;
        counts[key]++;
      }
      keep.push(it);
    }

    const normalized = keep.reverse();
    if (normalized.length !== items.length) {
      localStorage.setItem("sbpdclSecurityActivity", JSON.stringify(normalized));
    }
    return normalized;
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

    const counts = {};
    const keep = [];
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.activity === "Login successful") {
        const key = it.userId || "";
        counts[key] = counts[key] || 0;
        if (counts[key] >= 2) continue;
        counts[key]++;
      }
      keep.push(it);
    }
    localStorage.setItem("sbpdclSecurityActivity", JSON.stringify(keep.reverse()));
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
    const imgHtml =
      '<img src="' +
      photo +
      '" alt="Profile" style="width:100%;height:100%;object-fit:cover;border-radius:50%">';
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

function saveProfileChanges() {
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

  const emailTaken = getUsers().some(
    (u) =>
      u.userid.toLowerCase() !== currentUser.userid.toLowerCase() &&
      u.email.toLowerCase() === em.toLowerCase()
  );
  if (emailTaken) {
    msg.style.color = "#dc2626";
    msg.textContent = "This email address is already registered.";
    return;
  }

  currentUser = {
    ...currentUser,
    name,
    email: em,
    mobile: mob,
    designation: des,
    photo: pendingProfilePhoto
  };

  try {
    if (currentUser.userid === ADMIN_ID) {
      localStorage.setItem(
        "sbpdclAdminProfile",
        JSON.stringify({ name, email: em, mobile: mob, designation: des, photo: pendingProfilePhoto })
      );
    } else {
      const users = getUsers();
      const idx = users.findIndex(
        (u) => u.userid.toLowerCase() === currentUser.userid.toLowerCase()
      );
      if (idx !== -1) {
        users[idx] = {
          ...users[idx],
          name,
          email: em,
          mobile: mob,
          designation: des,
          photo: pendingProfilePhoto
        };
        localStorage.setItem("sbpdclAdmins", JSON.stringify(users));
      }
    }
  } catch {
    msg.style.color = "#dc2626";
    msg.textContent = "Could not save changes. The photo may be too large for browser storage.";
    return;
  }

  recordSecurityActivity("Profile updated");
  profileName.textContent = name;
  welcomeName.innerHTML =
    "Welcome, " +
    esc(name) +
    '! <span class="ui-ico ui-ico-md" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 11V5a1.5 1.5 0 0 1 3 0v5h1V3.5a1.5 1.5 0 0 1 3 0V10h1V5.5a1.5 1.5 0 0 1 3 0V12h1V8.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-2.5A6.5 6.5 0 0 1 4 15.5V9.5a1.5 1.5 0 0 1 3 0V11z"/></svg></span>';
  refreshProfileView();
  msg.style.color = "#7c3aed";
  msg.textContent = "Profile updated successfully!";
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

function updateAccountPassword() {
  const cur = currentPassword.value;
  const nw = newChangePassword.value;
  const cf = confirmChangePassword.value;
  const msg = changePasswordMessage;

  const err = (text) => {
    msg.style.color = "#dc2626";
    msg.textContent = text;
  };

  if (!cur || !nw || !cf) return err("Please fill in all password fields.");

  const stored =
    currentUser.userid === ADMIN_ID
      ? localStorage.getItem("sbpdclAdminPassword") || ADMIN_PASSWORD
      : getUsers().find((u) => u.userid.toLowerCase() === currentUser.userid.toLowerCase())
          ?.password;

  if (cur !== stored) return err("Current password is incorrect.");
  if (nw === cur) return err("New password must be different from the current password.");
  if (!Object.values(getPasswordRules(nw)).every(Boolean)) {
    return err("Your new password does not meet all the requirements.");
  }
  if (nw !== cf) return err("New password and confirmation do not match.");

  try {
    if (currentUser.userid === ADMIN_ID) {
      localStorage.setItem("sbpdclAdminPassword", nw);
    } else {
      const users = getUsers();
      const idx = users.findIndex(
        (u) => u.userid.toLowerCase() === currentUser.userid.toLowerCase()
      );
      if (idx === -1) return err("Account not found.");
      users[idx].password = nw;
      localStorage.setItem("sbpdclAdmins", JSON.stringify(users));
    }

    currentUser.password = nw;
    recordSecurityActivity("Password changed");
    renderSecurityPage();
    localStorage.removeItem(REMEMBER_KEY);
    rememberMe.checked = false;

    msg.style.color = "#7c3aed";
    msg.textContent = "Password updated successfully!";
    setTimeout(() => {
      closeChangePasswordModal();
      ["currentPassword", "newChangePassword", "confirmChangePassword"].forEach((id) => {
        document.getElementById(id).value = "";
      });
      updatePasswordStrength();
    }, 1100);
  } catch {
    err("Unable to save the new password in this browser.");
  }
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

function renderContactHistory() {
  const reqs = getContactRequests().filter(
    (i) => !currentUser || i.userId === currentUser.userid
  );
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
            <td><span class="contact-status">Submitted</span></td>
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

  const req = {
    id: "CMP-" + Date.now().toString().slice(-8),
    userId: currentUser.userid,
    name: currentUser.name || "",
    email: currentUser.email || "",
    mobile: currentUser.mobile || "",
    subject: contactSubject.value.trim(),
    department: contactDepartment.value,
    priority: contactPriority.value,
    message: contactMessage.value.trim(),
    attachmentName: att ? att.name : "",
    date: new Date().toLocaleDateString("en-IN"),
    createdAt: new Date().toISOString(),
    status: "Submitted"
  };

  if (!req.subject || !req.department || !req.message) {
    contactFormMessage.style.color = "#dc2626";
    contactFormMessage.textContent = "Please complete the subject, department and message fields.";
    return;
  }

  try {
    const all = getContactRequests();
    all.push(req);
    localStorage.setItem("sbpdclContactRequests", JSON.stringify(all));
    contactForm.reset();
    contactFormMessage.style.color = "#7c3aed";
    contactFormMessage.textContent = "Complaint submitted. Your reference ID is " + req.id + ".";
    renderContactHistory();
  } catch {
    contactFormMessage.style.color = "#dc2626";
    contactFormMessage.textContent = "Could not save your complaint. Browser storage may be full.";
  }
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

function updateScannerDatabaseStatus() {
  const loaded = sbpdclMeterIndex.size > 0;
  friendlyDbDot.style.color = loaded ? "#7c3aed" : "#e6a23c";
  friendlyDbText.textContent = loaded ? "Master database ready" : "Database not loaded";
}

function verifyMeterSerial() {
  const entered = meterSerialInput.value.trim();
  const key = normalizeMeterNumber(entered);

  if (!key) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner not-found">Enter or scan a meter serial number first.</div>';
    return;
  }
  if (!sbpdclMeterIndex.size) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner ambiguous">Master database is not loaded. Upload the authorized Excel/CSV database first.</div>';
    recordScannerActivity(entered, "Manual / Scan", "Database not loaded");
    return;
  }

  const matches = sbpdclMeterIndex.get(key) || [];
  if (!matches.length) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner not-found">METER NOT FOUND — No exact METER_NO match exists in the loaded master database.</div>';
    recordScannerActivity(entered, "QR / OCR / Manual", "Not found");
    return;
  }

  if (matches.length > 1) {
    meterVerificationResult.innerHTML =
      '<div class="verification-banner ambiguous">MULTIPLE RECORDS FOUND — ' +
      matches.length +
      ' rows match this meter number.</div><div class="meter-detail-grid">' +
      matches
        .slice(0, 6)
        .map(
          (r, i) =>
            '<div class="meter-detail"><small>Matching record ' +
            (i + 1) +
            "</small><strong>CA: " +
            esc(r.CA_NUMBER) +
            "</strong><strong>" +
            esc(r.CONSUMER_NAME) +
            "</strong><strong>Section: " +
            esc(r.SECTION) +
            "</strong></div>"
        )
        .join("") +
      "</div>";
    recordScannerActivity(entered, "QR / OCR / Manual", "Ambiguous");
    return;
  }

  const r = matches[0];
  const fields = [
    ["Meter SR Number", r.METER_NO],
    ["Meter Make", r.MERER_MAKE],
    ["Meter Digits", r.METER_DIGIT],
    ["CA Number", r.CA_NUMBER],
    ["Account Number", r.ACCOUNT_NO],
    ["Consumer Name", r.CONSUMER_NAME],
    ["Consumer Status", r.CONSUMER_STATUS],
    ["Mobile Number", r.MOBILE_NO],
    ["Circle", r.CIRCLE],
    ["Division", r.DIVISION],
    ["Subdivision", r.SUB_DIVISION],
    ["Section", r.SECTION],
    ["Address", [r.ADDRESS_1, r.ADDRESS_2, r.ADDRESS_3].filter(Boolean).join(", ")],
    ["Connection Type", r.CONNECTION_TYPE],
    ["Consumer Type", r.CONSUMER_TYPE],
    ["Contracted Load", [r.CONTRACTED_LOAD, r.LOAD_UNIT].filter(Boolean).join(" ")],
    ["Meter Status", r.METERED_UNMETERED],
    ["Meter Change Date", r.METER_CHANGE_DATE]
  ].filter(([, v]) => v != null && String(v).trim() !== "");

  meterVerificationResult.innerHTML =
    '<div class="verification-banner found">METER VERIFIED — One exact METER_NO match found in the loaded master database.</div><div class="meter-detail-grid">' +
    fields
      .map(
        ([label, val]) =>
          '<div class="meter-detail"><small>' +
          esc(label) +
          "</small><strong>" +
          esc(val) +
          "</strong></div>"
      )
      .join("") +
    "</div>";
  recordScannerActivity(entered, "QR / OCR / Manual", "Verified");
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

/* ==================== MASTER DATABASE UPLOAD & IMPORT ==================== */
function setDatabaseMessage(msg, type = "") {
  dbUploadMessage.textContent = msg;
  dbUploadMessage.className = "db-message" + (type ? " " + type : "");
}

function clearDatabaseSelection() {
  databaseFile.value = "";
  pendingDatabaseFile = null;
  pendingDatabaseValidation = null;
  dbSelectedFile.style.display = "none";
  dbValidateButton.disabled = true;
  dbPreviewPanel.style.display = "none";
  setDatabaseMessage("");
}

function handleDatabaseFileSelection(file) {
  if (!file) return;
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
    setDatabaseMessage(
      "Unsupported file type. Please select an XLSX, XLS or CSV file.",
      "error"
    );
    return;
  }
  pendingDatabaseFile = file;
  dbSelectedFile.style.display = "flex";
  dbSelectedFileName.textContent = file.name;
  dbSelectedFileMeta.textContent =
    (file.size / (1024 * 1024)).toFixed(2) + " MB • Ready to validate";
  dbValidateButton.disabled = false;
  dbPreviewPanel.style.display = "none";
  setDatabaseMessage(
    "File selected. Choose Replace or Append, then validate the file.",
    "success"
  );
}

function selectedDatabaseMode() {
  return document.querySelector('input[name="dbImportMode"]:checked')?.value || "replace";
}

function setDatabaseProgress(pct, msg) {
  dbProgressWrap.style.display = "block";
  dbProgressBar.style.width = pct + "%";
  dbProgressText.textContent = msg;
}

async function validateSelectedDatabase() {
  if (!pendingDatabaseFile) {
    setDatabaseMessage("Select an Excel or CSV file first.", "error");
    return;
  }
  dbValidateButton.disabled = true;
  setDatabaseProgress(5, "Opening file…");

  try {
    await loadScannerLibrary("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js");
    const buf = await pendingDatabaseFile.arrayBuffer();
    setDatabaseProgress(15, "Checking workbook headings…");

    const hb = XLSX.read(buf, {
      type: "array",
      bookSheets: true,
      bookProps: false,
      sheetRows: 3,
      cellText: true
    });
    if (!hb.SheetNames?.length) {
      throw new Error("No worksheet was found in this workbook.");
    }

    const norm = (v) =>
      String(v ?? "")
        .replace(/^\uFEFF/, "")
        .trim()
        .toUpperCase()
        .replace(/[\s\-\/]+/g, "_")
        .replace(/[^A-Z0-9_]/g, "")
        .replace(/_+/g, "_");

    const aliases = {
      METER_NO: [
        "METER_NO",
        "METERNO",
        "METER_NUMBER",
        "METER_SERIAL_NO",
        "METER_SERIAL_NUMBER",
        "SERIAL_NO",
        "SERIAL_NUMBER",
        "SR_NO"
      ],
      CYCLE_MONTH: ["CYCLE_MONTH"],
      CYCLE_YEAR: ["CYCLE_YEAR"],
      CIRCLE: ["CIRCLE"],
      DIVISION: ["DIVISION"],
      SUB_DIVISION: ["SUB_DIVISION", "SUBDIVISION"],
      SECTION: ["SECTION"],
      CA_NUMBER: ["CA_NUMBER", "CA_NO"],
      ACCOUNT_NO: ["ACCOUNT_NO", "ACCOUNT_NUMBER"],
      INSTALLATION_NO: ["INSTALLATION_NO"],
      CONSUMER_NAME: ["CONSUMER_NAME", "NAME"],
      FATHER_NAME: ["FATHER_NAME"],
      ADDRESS_1: ["ADDRESS_1"],
      ADDRESS_2: ["ADDRESS_2"],
      ADDRESS_3: ["ADDRESS_3"],
      DISTRICT_NAME: ["DISTRICT_NAME"],
      EMAIL: ["EMAIL"],
      MOBILE_NO: ["MOBILE_NO", "MOBILE_NUMBER", "PHONE_NO"],
      CONSUMER_STATUS: ["CONSUMER_STATUS"],
      CONTRACTED_LOAD: ["CONTRACTED_LOAD"],
      CONNECTED_LOAD: ["CONNECTED_LOAD"],
      LOAD_UNIT: ["LOAD_UNIT"],
      TARIFF_CODE: ["TARIFF_CODE"],
      RURAL_URBAN: ["RURAL_URBAN"],
      METERED_UNMETERED: ["METERED_UNMETERED"],
      METER_DIGIT: ["METER_DIGIT"],
      MERER_MAKE: ["MERER_MAKE", "METER_MAKE"],
      CONNECTION_TYPE: ["CONNECTION_TYPE"],
      CONSUMER_TYPE: ["CONSUMER_TYPE"],
      PHASE: ["PHASE"],
      NET_METER: ["NET_METER"],
      METER_CHANGE_DATE: ["METER_CHANGE_DATE"]
    };

    let sheetName = null;
    let headerRowIndex = -1;

    for (const sn of hb.SheetNames) {
      const sh = hb.Sheets[sn];
      if (!sh) continue;
      const previewRows = XLSX.utils.sheet_to_json(sh, {
        header: 1,
        range: 0,
        defval: "",
        raw: false,
        blankrows: false
      });
      for (let r = 0; r < Math.min(previewRows.length, 50); r++) {
        if ((previewRows[r] || []).map(norm).some((v) => aliases.METER_NO.includes(v))) {
          sheetName = sn;
          headerRowIndex = r;
          break;
        }
      }
      if (sheetName) break;
    }

    if (!sheetName) {
      throw new Error("The workbook was opened, but no METER_NO heading was found.");
    }

    setDatabaseProgress(25, "Reading meter records from " + sheetName + "…");
    const fullBook = XLSX.read(buf, {
      type: "array",
      cellDates: true,
      dense: true,
      raw: false
    });
    const fullSheet = fullBook.Sheets[sheetName];
    if (!fullSheet) throw new Error("The detected worksheet could not be reopened.");

    const allRows = XLSX.utils.sheet_to_json(fullSheet, {
      header: 1,
      range: headerRowIndex,
      defval: "",
      raw: false,
      blankrows: false
    });

    const header = (allRows[0] || []).map(norm);
    const colIdx = {};
    for (const [col, names] of Object.entries(aliases)) {
      const idx = header.findIndex((v) => names.includes(v));
      if (idx >= 0) colIdx[col] = idx;
    }
    if (colIdx.METER_NO === undefined) {
      throw new Error("METER_NO could not be mapped during import.");
    }

    const rows = [];
    const preview = [];
    const seen = new Set();
    let blank = 0;
    let dup = 0;
    const dataRows = allRows.slice(1);

    for (let i = 0; i < dataRows.length; i++) {
      const srcRow = dataRows[i] || [];
      const row = {};
      for (const [col, idx] of Object.entries(colIdx)) {
        const val = srcRow[idx];
        row[col] = val instanceof Date ? val.toLocaleDateString("en-IN") : val;
      }

      const mKey = normalizeMeterNumber(row.METER_NO);
      if (!mKey) {
        if (srcRow.some((v) => String(v ?? "").trim() !== "")) blank++;
        continue;
      }
      if (seen.has(mKey)) dup++;
      seen.add(mKey);
      rows.push(row);
      if (preview.length < 15) preview.push(row);

      if (i > 0 && i % 5000 === 0) {
        setDatabaseProgress(
          30 + Math.round((i / Math.max(1, dataRows.length)) * 60),
          "Validating " +
            i.toLocaleString("en-IN") +
            " of " +
            dataRows.length.toLocaleString("en-IN") +
            " records…"
        );
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (!rows.length) {
      throw new Error("The METER_NO column contains no usable meter numbers.");
    }

    pendingDatabaseValidation = {
      rows,
      preview,
      columns: Object.keys(colIdx),
      validRows: rows.length,
      uniqueMeters: seen.size,
      duplicateRows: dup,
      blankRows: blank,
      totalRows: dataRows.length,
      fileName: pendingDatabaseFile.name,
      mode: selectedDatabaseMode()
    };

    renderDatabaseValidation();
    setDatabaseProgress(100, "Validation complete.");
    dbPreviewPanel.style.display = "block";
    dbPreviewPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    setDatabaseMessage(
      "Successfully read " +
        rows.length.toLocaleString("en-IN") +
        " meter records from " +
        sheetName +
        ". Review the preview and confirm the import.",
      "success"
    );
  } catch (e) {
    setDatabaseMessage("Validation failed: " + (e.message || "Unknown error"), "error");
    dbPreviewPanel.style.display = "none";
  } finally {
    dbValidateButton.disabled = false;
    setTimeout(() => (dbProgressWrap.style.display = "none"), 1200);
  }
}

function renderDatabaseValidation() {
  const v = pendingDatabaseValidation;
  if (!v) return;
  dbValidationSummary.innerHTML = [
    ["Rows read", v.totalRows.toLocaleString("en-IN"), ""],
    ["Valid rows", v.validRows.toLocaleString("en-IN"), ""],
    ["Duplicate rows", v.duplicateRows.toLocaleString("en-IN"), v.duplicateRows ? "warn" : ""],
    ["Blank meter numbers", v.blankRows.toLocaleString("en-IN"), v.blankRows ? "warn" : ""]
  ]
    .map(
      ([label, val, cls]) =>
        '<div class="db-validation-item ' +
        cls +
        '"><small>' +
        label +
        "</small><b>" +
        val +
        "</b></div>"
    )
    .join("");

  dbPreviewCount.textContent = v.validRows.toLocaleString("en-IN") + " valid rows detected";
  dbPreviewStatus.textContent = v.mode === "replace" ? "Replace selected" : "Append selected";
  renderDatabasePreview();
}

function renderDatabasePreview() {
  const v = pendingDatabaseValidation;
  if (!v) return;
  const query = (dbPreviewSearch?.value || "").toLowerCase();
  const rows = v.preview.filter(
    (r) => !query || v.columns.some((c) => String(r[c] ?? "").toLowerCase().includes(query))
  );
  const cols = v.columns.slice(0, 8);
  dbPreviewHead.innerHTML = "<tr>" + cols.map((c) => "<th>" + esc(c) + "</th>").join("") + "</tr>";
  dbPreviewBody.innerHTML = rows.length
    ? rows
        .map(
          (r) => "<tr>" + cols.map((c) => "<td>" + esc(r[c]) + "</td>").join("") + "</tr>"
        )
        .join("")
    : '<tr><td colspan="8" class="db-empty-cell">No preview rows match your search.</td></tr>';
}

function cancelDatabaseImport() {
  pendingDatabaseValidation = null;
  dbPreviewPanel.style.display = "none";
  setDatabaseMessage("Import cancelled. The current database has not been changed.");
}

function confirmDatabaseImport() {
  const v = pendingDatabaseValidation;
  if (!v) return;
  const mode = v.mode;
  const next = mode === "append" ? new Map(sbpdclMeterIndex) : new Map();
  let added = 0;
  let dupCur = 0;

  for (const row of v.rows) {
    const key = normalizeMeterNumber(row.METER_NO);
    if (!key) continue;
    if (next.has(key)) {
      dupCur++;
      next.get(key).push(row);
    } else {
      next.set(key, [row]);
      added++;
    }
  }

  sbpdclMeterIndex = next;
  sbpdclMeterDatabaseName =
    mode === "append" && sbpdclMeterDatabaseName
      ? sbpdclMeterDatabaseName + " + " + v.fileName
      : v.fileName;

  const dt = new Date().toLocaleString("en-IN");
  databaseLastImportStats = {
    validRows: v.validRows,
    duplicateRows: v.duplicateRows + dupCur
  };
  databaseUploadHistory.unshift({
    file: v.fileName,
    mode: mode === "replace" ? "Replace" : "Append",
    valid: v.validRows,
    duplicates: v.duplicateRows + dupCur,
    date: dt,
    status: "Completed"
  });
  databaseUploadHistory = databaseUploadHistory.slice(0, 20);

  updateScannerDatabaseStatus();
  renderDatabaseOverview();
  renderDatabaseUploadHistory();
  updateDashboardStats();
  dbPreviewPanel.style.display = "none";
  dbProgressWrap.style.display = "none";
  setDatabaseMessage(
    (mode === "replace" ? "Database replaced. " : "Database appended. ") +
      v.validRows.toLocaleString("en-IN") +
      " valid rows processed; " +
      added.toLocaleString("en-IN") +
      " new unique meter numbers added; " +
      (v.duplicateRows + dupCur).toLocaleString("en-IN") +
      " duplicate rows flagged.",
    "success"
  );

  pendingDatabaseValidation = null;
  databaseFile.value = "";
  pendingDatabaseFile = null;
  dbSelectedFile.style.display = "none";
  dbValidateButton.disabled = true;

  alert(
    "Database import completed.\nMode: " +
      (mode === "replace" ? "Replace" : "Append") +
      "\nValid rows: " +
      v.validRows.toLocaleString("en-IN") +
      "\nNew unique meters: " +
      added.toLocaleString("en-IN") +
      "\nDuplicate rows flagged: " +
      (v.duplicateRows + dupCur).toLocaleString("en-IN")
  );
}

function renderDatabaseOverview() {
  dbTotalMeters.textContent = sbpdclMeterIndex.size.toLocaleString("en-IN");
  dbValidRows.textContent = databaseLastImportStats
    ? databaseLastImportStats.validRows.toLocaleString("en-IN")
    : "—";
  dbDuplicateRows.textContent = databaseLastImportStats
    ? databaseLastImportStats.duplicateRows.toLocaleString("en-IN")
    : "—";
  dbLastUpload.textContent = databaseUploadHistory.length
    ? databaseUploadHistory[0].date.split(",")[0]
    : "—";
  dbLastUploadName.textContent = databaseUploadHistory.length
    ? databaseUploadHistory[0].file
    : "No upload yet";
  dbPageStatus.innerHTML = sbpdclMeterIndex.size
    ? '<i style="background:#7c3aed"></i> Database loaded'
    : "<i></i> No database loaded";
  dbPageStatus.style.background = sbpdclMeterIndex.size ? "#f3e8ff" : "#fff5e5";
  dbPageStatus.style.color = sbpdclMeterIndex.size ? "#5b21b6" : "#a66b12";
}

function renderDatabaseUploadHistory() {
  dbUploadHistoryBody.innerHTML = databaseUploadHistory.length
    ? databaseUploadHistory
        .map(
          (i) =>
            "<tr><td>" +
            esc(i.file) +
            "</td><td>" +
            esc(i.mode) +
            "</td><td>" +
            i.valid.toLocaleString("en-IN") +
            "</td><td>" +
            i.duplicates.toLocaleString("en-IN") +
            "</td><td>" +
            esc(i.date) +
            "</td><td><span class='scanner-result-pill'>" +
            esc(i.status) +
            "</span></td></tr>"
        )
        .join("")
    : '<tr><td colspan="6" class="db-empty-cell">No upload history yet.</td></tr>';
}

function downloadDatabaseTemplate() {
  const headers = [
    "METER_NO",
    "MERER_MAKE",
    "METER_DIGIT",
    "CA_NUMBER",
    "ACCOUNT_NO",
    "CONSUMER_NAME",
    "CONSUMER_STATUS",
    "MOBILE_NO",
    "CIRCLE",
    "DIVISION",
    "SUB_DIVISION",
    "SECTION",
    "ADDRESS_1",
    "ADDRESS_2",
    "ADDRESS_3",
    "CONNECTION_TYPE",
    "CONSUMER_TYPE",
    "CONTRACTED_LOAD",
    "LOAD_UNIT",
    "METERED_UNMETERED",
    "METER_CHANGE_DATE"
  ];
  const blob = new Blob([headers.join(",") + "\r\n"], {
    type: "text/csv;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "SBPDCL_Meter_Master_Template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/* Database File Drag & Drop Listeners */
databaseFile.addEventListener("change", function () {
  if (this.files?.[0]) handleDatabaseFileSelection(this.files[0]);
});

document.querySelectorAll('input[name="dbImportMode"]').forEach((input) => {
  input.addEventListener("change", () => {
    dbReplaceChoice.classList.toggle("selected", selectedDatabaseMode() === "replace");
    dbAppendChoice.classList.toggle("selected", selectedDatabaseMode() === "append");
  });
});

dbDropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dbDropzone.classList.add("drag-over");
});

dbDropzone.addEventListener("dragleave", () => {
  dbDropzone.classList.remove("drag-over");
});

dbDropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dbDropzone.classList.remove("drag-over");
  if (e.dataTransfer.files?.[0]) handleDatabaseFileSelection(e.dataTransfer.files[0]);
});

/* ==================== THEME & INIT ==================== */
function applyTheme(theme) {
  const isNight = theme === "night";
  document.body.classList.toggle("night-theme", isNight);
  themeToggle.innerHTML = isNight
    ? '<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a5 5 0 1 0 5 5 5 5 0 0 0-5-5zm0-5h-1v3h1V2zm0 17h-1v3h1v-3zM5 11H2v1h3v-1zm20 0h-3v1h3v-1zM6.34 4.93l-.71.71 2.12 2.12.71-.71-2.12-2.12zm11.31 11.31-.71.71 2.12 2.12.71-.71-2.12-2.12zm1.41-11.31-2.12 2.12.71.71 2.12-2.12-.71-.71zM7.76 16.24l-2.12 2.12.71.71 2.12-2.12-.71-.71z"/></svg>'
    : '<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  themeToggle.setAttribute("aria-label", isNight ? "Switch to day theme" : "Switch to night theme");
  themeToggle.setAttribute("title", isNight ? "Switch to day theme" : "Switch to night theme");
}

function toggleTheme() {
  const next = document.body.classList.contains("night-theme") ? "day" : "night";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
}

/* Initial App Setup */
applyTheme(localStorage.getItem(THEME_KEY) || "day");
restoreRememberedCredentials();

rememberMe.addEventListener("change", function () {
  if (!this.checked) localStorage.removeItem(REMEMBER_KEY);
});

password.addEventListener("keydown", (e) => {
  if (e.key === "Enter") login();
});
