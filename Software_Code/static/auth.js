// User data (in real app, this would be on server)
let users = JSON.parse(localStorage.getItem('users')) || [];
let currentUser = JSON.parse(localStorage.getItem('currentUser')) || null;

// Initialize auth check
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    updateUIForUser();
});

// Check if user is authenticated
function checkAuth() {
    const protectedPages = ['index.html', 'dashboard.html'];
    const currentPage = window.location.pathname.split('/').pop();
    
    if (protectedPages.includes(currentPage) && !currentUser) {
        window.location.href = 'login.html';
    }
}

// Handle Login
function handleLogin(event) {
    event.preventDefault();
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const remember = document.querySelector('input[name="remember"]')?.checked;
    
    // Show loading state
    const loginBtn = document.getElementById('loginBtn');
    const originalText = loginBtn.innerHTML;
    loginBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';
    loginBtn.disabled = true;
    
    // Simulate API call
    setTimeout(() => {
        // Find user (in real app, this would be server-side)
        const user = users.find(u => u.email === email && u.password === password);
        
        if (user) {
            // Successful login
            currentUser = {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                phone: user.phone,
                name: `${user.firstName} ${user.lastName}`
            };
            
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            
            showToast('Login successful! Redirecting...', 'success');
            
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 1500);
        } else {
            // Failed login
            loginBtn.innerHTML = originalText;
            loginBtn.disabled = false;
            
            showToast('Invalid email or password', 'error');
        }
    }, 1500);
}

// Handle Register
function handleRegister(event) {
    event.preventDefault();
    
    const firstName = document.getElementById('firstName').value;
    const lastName = document.getElementById('lastName').value;
    const email = document.getElementById('email').value;
    const phone = document.getElementById('phone').value;
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    
    // Validate passwords match
    if (password !== confirmPassword) {
        showToast('Passwords do not match', 'error');
        return;
    }
    
    // Check password strength
    const strength = checkPasswordStrength(password);
    if (strength < 3) {
        showToast('Please choose a stronger password', 'warning');
        return;
    }
    
    // Check if user exists
    if (users.some(u => u.email === email)) {
        showToast('Email already registered', 'error');
        return;
    }
    
    // Show loading state
    const registerBtn = document.getElementById('registerBtn');
    const originalText = registerBtn.innerHTML;
    registerBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating account...';
    registerBtn.disabled = true;
    
    // Create new user
    setTimeout(() => {
        const newUser = {
            id: Date.now(),
            firstName,
            lastName,
            email,
            phone,
            password,
            createdAt: new Date().toISOString(),
            preferences: {
                notifications: 'all',
                theme: 'light'
            }
        };
        
        users.push(newUser);
        localStorage.setItem('users', JSON.stringify(users));
        
        showToast('Account created successfully! Redirecting to login...', 'success');
        
        setTimeout(() => {
            window.location.href = 'login.html';
        }, 2000);
    }, 1500);
}

// Check password strength
function checkPasswordStrength(password) {
    let strength = 0;
    
    if (password.length >= 8) strength++;
    if (password.match(/[a-z]+/)) strength++;
    if (password.match(/[A-Z]+/)) strength++;
    if (password.match(/[0-9]+/)) strength++;
    if (password.match(/[$@#&!]+/)) strength++;
    
    // Update strength bars if on register page
    const bars = document.querySelectorAll('.strength-bar');
    bars.forEach((bar, index) => {
        if (index < strength) {
            bar.classList.add('active');
        } else {
            bar.classList.remove('active');
        }
    });
    
    return strength;
}

// Toggle password visibility
function togglePassword(inputId) {
    const input = document.getElementById(inputId);
    const button = input.nextElementSibling;
    const icon = button.querySelector('i');
    
    if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'fas fa-eye-slash';
    } else {
        input.type = 'password';
        icon.className = 'fas fa-eye';
    }
}

// Social login
function socialLogin(provider) {
    showToast(`Signing in with ${provider}...`, 'info');
    
    // Simulate social login
    setTimeout(() => {
        const mockUser = {
            id: Date.now(),
            firstName: 'John',
            lastName: 'Doe',
            email: `john@${provider}.com`,
            name: 'John Doe'
        };
        
        currentUser = mockUser;
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        
        showToast(`Signed in with ${provider}!`, 'success');
        
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1500);
    }, 1500);
}

// Logout
function logout() {
    localStorage.removeItem('currentUser');
    currentUser = null;
    
    showToast('Logged out successfully', 'success');
    
    setTimeout(() => {
        window.location.href = 'login.html';
    }, 1500);
}

// Update UI for logged in user
function updateUIForUser() {
    if (currentUser) {
        const userName = document.getElementById('userName');
        const welcomeUser = document.getElementById('welcomeUser');
        
        if (userName) userName.textContent = currentUser.name || currentUser.email;
        if (welcomeUser) welcomeUser.textContent = currentUser.firstName || currentUser.email;
    }
}

// Profile functions
function showProfile() {
    closeAllDropdowns();
    
    if (!currentUser) {
        window.location.href = 'login.html';
        return;
    }
    
    const modal = document.getElementById('profileModal');
    if (modal) {
        // Populate form with user data
        document.getElementById('profileName').value = currentUser.name || '';
        document.getElementById('profileEmail').value = currentUser.email || '';
        document.getElementById('profilePhone').value = currentUser.phone || '';
        document.getElementById('notificationPref').value = currentUser.preferences?.notifications || 'all';
        
        modal.classList.add('show');
    }
}

function showSettings() {
    closeAllDropdowns();
    const modal = document.getElementById('settingsModal');
    if (modal) {
        modal.classList.add('show');
    }
}

function saveSettings() {
    showToast('Settings saved successfully', 'success');
    closeModal('settingsModal');
}

// Forgot password
function showForgotPassword() {
    const modal = document.getElementById('forgotModal');
    if (modal) {
        modal.classList.add('show');
    }
}

function sendResetLink() {
    const email = document.getElementById('resetEmail').value;
    
    if (!email) {
        showToast('Please enter your email', 'warning');
        return;
    }
    
    showToast(`Reset link sent to ${email}`, 'success');
    closeModal('forgotModal');
}

// Terms and privacy
function showTerms() {
    const modal = document.getElementById('termsModal');
    if (modal) {
        modal.classList.add('show');
    }
}

function showPrivacy() {
    showToast('Privacy policy will be displayed here', 'info');
}

// Modal management
function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('show');
    }
}

// Close modal when clicking outside
window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('show');
    }
}

// User menu dropdown
document.addEventListener('click', (e) => {
    const userMenu = document.getElementById('userDropdown');
    const userBtn = document.getElementById('userMenuBtn');
    
    if (userBtn && userBtn.contains(e.target)) {
        userMenu.classList.toggle('show');
    } else if (userMenu && !userMenu.contains(e.target)) {
        userMenu.classList.remove('show');
    }
});

function closeAllDropdowns() {
    const dropdowns = document.querySelectorAll('.user-dropdown');
    dropdowns.forEach(d => d.classList.remove('show'));
}

// Export data
function exportData() {
    if (!currentUser) return;
    
    const userData = {
        user: currentUser,
        medicines: medicines || [],
        alertHistory: alertHistory || [],
        exportDate: new Date().toISOString()
    };
    
    const dataStr = JSON.stringify(userData, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `mediremind-export-${new Date().toISOString().split('T')[0]}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
    
    showToast('Data exported successfully', 'success');
    closeAllDropdowns();
}

// Toast notification
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Password strength checker for register page
if (document.getElementById('password')) {
    document.getElementById('password').addEventListener('input', (e) => {
        checkPasswordStrength(e.target.value);
    });
}

// Auto-redirect if already logged in
if (window.location.pathname.includes('login.html') || window.location.pathname.includes('register.html')) {
    if (currentUser) {
        window.location.href = 'index.html';
    }
}