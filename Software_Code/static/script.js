// ==================== API CONFIGURATION ====================
const API_BASE = 'http://localhost:5000/api';

// ==================== MEDICINE DATA ====================
let medicines = [
    { id: 1, name: 'Medicine A', icon: 'fa-capsules', morning: '08:00', evening: '20:00', irStatus: 0, lastIRStatus: -1 },
    { id: 2, name: 'Medicine B', icon: 'fa-tablets', morning: '09:00', evening: '21:00', irStatus: 0, lastIRStatus: -1 },
    { id: 3, name: 'Medicine C', icon: 'fa-syringe', morning: '10:00', evening: '22:00', irStatus: 0, lastIRStatus: -1 },
    { id: 4, name: 'Medicine D', icon: 'fa-prescription-bottle', morning: '11:00', evening: '23:00', irStatus: 0, lastIRStatus: -1 }
];

let emergencyContacts = [];
let alertHistory = [];
let selectedBoxes = ['1', '2', '3', '4'];
let currentUser = null;
let refreshInterval = null;

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Page loaded, initializing...');
    
    // Load user data
    await loadUserData();
    
    // Initialize theme
    initTheme();
    
    // Initialize UI
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    renderScheduleGrid();
    renderContacts();
    updateSummaryCards();
    
    // Fetch data from server
    await fetchMedicineStatus();
    await fetchEmergencyContacts();
    await fetchAlertHistory();
    await checkSystemHealth();
    
    // Start auto-refresh for medicine status only
    startAutoRefresh();
    
    // Event listeners
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);
    document.getElementById('userMenuBtn').addEventListener('click', toggleUserMenu);
    
    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
        const dropdown = document.getElementById('userDropdown');
        const btn = document.getElementById('userMenuBtn');
        if (btn && dropdown && !btn.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.remove('show');
        }
    });
});

// ==================== AUTO REFRESH (Medicine Status Only) ====================
function startAutoRefresh() {
    // Clear existing interval if any
    if (refreshInterval) {
        clearInterval(refreshInterval);
    }
    
    // Set new interval - refresh only medicine status every 15 seconds
    refreshInterval = setInterval(async () => {
        console.log('Auto-refreshing medicine status...');
        await refreshMedicineStatusOnly();
    }, 15000); // 15 seconds
}

async function refreshMedicineStatusOnly() {
    try {
        // Show refresh indicator on medicine cards
        showRefreshIndicator();
        
        // Fetch only medicine status
        const response = await fetch('/api/medicines/status');
        const result = await response.json();
        
        if (result.success) {
            let statusChanged = false;
            
            // Update medicine data
            result.medicines.forEach(med => {
                const localMed = medicines.find(m => m.id === med.id);
                if (localMed) {
                    const oldStatus = localMed.irStatus;
                    localMed.irStatus = med.irStatus;
                    localMed.morning = med.morning || localMed.morning;
                    localMed.evening = med.evening || localMed.evening;
                    
                    // Check if status changed
                    if (oldStatus !== med.irStatus && oldStatus !== -1) {
                        statusChanged = true;
                        if (med.irStatus === 0) {
                            addTimelineEvent('success', `${med.name}`, 'Medicine placed in box');
                        } else {
                            addTimelineEvent('warning', `${med.name}`, 'Medicine removed from box!');
                        }
                    }
                }
            });
            
            // Update ONLY medicine cards (not the whole page)
            updateMedicineCardsOnly();
            updateSummaryCards();
            
            // Update last update time
            document.getElementById('lastUpdate').textContent = `Last update: ${new Date(result.timestamp).toLocaleTimeString()}`;
            document.getElementById('cloudStatus').innerHTML = '<i class="fas fa-check-circle"></i> ThingSpeak Connected';
            document.getElementById('cloudStatus').style.color = '#10b981';
            
            if (statusChanged) {
                console.log('Medicine status changed, cards updated');
            }
        } else {
            console.error('Failed to fetch status:', result.error);
            document.getElementById('cloudStatus').innerHTML = '<i class="fas fa-exclamation-triangle"></i> Connection Error';
            document.getElementById('cloudStatus').style.color = '#ef4444';
        }
    } catch (error) {
        console.error('Error refreshing medicine status:', error);
        document.getElementById('cloudStatus').innerHTML = '<i class="fas fa-exclamation-triangle"></i> Connection Error';
        document.getElementById('cloudStatus').style.color = '#ef4444';
    } finally {
        hideRefreshIndicator();
    }
}

// ==================== UPDATE ONLY MEDICINE CARDS ====================
function updateMedicineCardsOnly() {
    const grid = document.getElementById('medicinesGrid');
    if (!grid) return;
    
    // Clear and rebuild only the medicine cards
    grid.innerHTML = '';
    
    medicines.forEach(med => {
        const statusText = med.irStatus === 0 ? '✓ Present' : '❌ Missing';
        const statusClass = med.irStatus === 0 ? 'status-present' : 'status-missing';
        
        const card = document.createElement('div');
        card.className = `medicine-card ${med.irStatus === 1 ? 'missed' : ''}`;
        card.innerHTML = `
            <div class="medicine-header">
                <span class="medicine-name">${med.name}</span>
                <span class="medicine-status ${statusClass}">${statusText}</span>
            </div>
            <div class="medicine-icon">
                <i class="fas ${med.icon}"></i>
            </div>
            <div class="dose-times">
                <div class="dose-item">
                    <span class="dose-label">Morning</span>
                    <span class="dose-time">${med.morning}</span>
                </div>
                <div class="dose-item">
                    <span class="dose-label">Evening</span>
                    <span class="dose-time">${med.evening}</span>
                </div>
            </div>
            <div style="text-align: center; margin-top: 10px; font-size: 0.8rem; color: var(--text-secondary);">
                <i class="fas ${med.irStatus === 0 ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i>
                ${med.irStatus === 0 ? 'Medicine Ready' : 'Please refill medicine'}
            </div>
        `;
        grid.appendChild(card);
    });
}

// ==================== REFRESH INDICATOR ====================
function showRefreshIndicator() {
    const grid = document.getElementById('medicinesGrid');
    if (grid) {
        grid.style.opacity = '0.6';
        grid.style.transition = 'opacity 0.3s ease';
    }
}

function hideRefreshIndicator() {
    const grid = document.getElementById('medicinesGrid');
    if (grid) {
        grid.style.opacity = '1';
    }
}

// ==================== USER FUNCTIONS ====================
// ==================== USER FUNCTIONS ====================
async function loadUserData() {
    try {
        const response = await fetch('/api/check-auth');
        const data = await response.json();
        
        console.log('Auth check response:', data);
        
        if (data.authenticated) {
            currentUser = data.user;
            
            // Get display name - try multiple possible fields
            let displayName = '';
            let welcomeName = '';
            
            if (currentUser.fullName) {
                displayName = currentUser.fullName;
                welcomeName = currentUser.fullName.split(' ')[0];
            } else if (currentUser.firstName) {
                displayName = `${currentUser.firstName} ${currentUser.lastName || ''}`.trim();
                welcomeName = currentUser.firstName;
            } else if (currentUser.email) {
                displayName = currentUser.email.split('@')[0];
                welcomeName = displayName;
            } else {
                displayName = 'User';
                welcomeName = 'User';
            }
            
            // Update UI elements - Navbar
            const userNameSpan = document.getElementById('userName');
            const welcomeUserSpan = document.getElementById('welcomeUser');
            
            if (userNameSpan) userNameSpan.textContent = displayName;
            if (welcomeUserSpan) welcomeUserSpan.textContent = welcomeName;
            
            // Update Profile Card
            const profileName = document.getElementById('profileName');
            const profileEmail = document.getElementById('profileEmail');
            const profilePhone = document.getElementById('profilePhone');
            const profileAge = document.getElementById('profileAge');
            const profileGender = document.getElementById('profileGender');
            const profileLocation = document.getElementById('profileLocation');
            
            if (profileName) profileName.textContent = displayName;
            if (profileEmail) profileEmail.textContent = currentUser.email || '--';
            if (profilePhone) profilePhone.textContent = currentUser.phone || '--';
            if (profileAge) profileAge.textContent = currentUser.age || '--';
            if (profileGender) profileGender.textContent = (currentUser.gender || '--').charAt(0).toUpperCase() + (currentUser.gender || '--').slice(1);
            if (profileLocation) profileLocation.textContent = currentUser.state || '--';
            
            console.log('User loaded:', displayName);
        } else {
            console.log('Not authenticated');
            window.location.href = '/static/login.html';
        }
    } catch (error) {
        console.error('Error loading user:', error);
        window.location.href = '/static/login.html';
    }
}

async function logout() {
    try {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/static/login.html';
    } catch (error) {
        console.error('Logout error:', error);
        window.location.href = '/static/login.html';
    }
}

// ==================== THEME FUNCTIONS ====================
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.body.className = savedTheme + '-theme';
}

function toggleTheme() {
    const isDark = document.body.classList.contains('dark-theme');
    const newTheme = isDark ? 'light' : 'dark';
    document.body.className = newTheme + '-theme';
    localStorage.setItem('theme', newTheme);
    showToast(`Switched to ${newTheme} mode`, 'info');
}

function toggleUserMenu() {
    const dropdown = document.getElementById('userDropdown');
    if (dropdown) {
        dropdown.classList.toggle('show');
    }
}

// ==================== DATE/TIME FUNCTIONS ====================
function updateDateTime() {
    const now = new Date();
    
    document.getElementById('currentTime').textContent = now.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        second: '2-digit'
    });
    
    document.getElementById('currentDate').textContent = now.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

// ==================== API CALLS ====================
async function fetchMedicineStatus() {
    try {
        console.log('Fetching medicine status...');
        const response = await fetch('/api/medicines/status');
        const result = await response.json();
        
        if (result.success) {
            console.log('Medicine status received:', result);
            result.medicines.forEach(med => {
                const localMed = medicines.find(m => m.id === med.id);
                if (localMed) {
                    const oldStatus = localMed.irStatus;
                    localMed.irStatus = med.irStatus;
                    localMed.morning = med.morning || localMed.morning;
                    localMed.evening = med.evening || localMed.evening;
                    
                    if (oldStatus !== med.irStatus && oldStatus !== -1) {
                        if (med.irStatus === 0) {
                            addTimelineEvent('success', `${med.name}`, 'Medicine placed in box');
                        } else {
                            addTimelineEvent('warning', `${med.name}`, 'Medicine removed from box!');
                        }
                    }
                }
            });
            
            // Update only medicine cards
            updateMedicineCardsOnly();
            updateSummaryCards();
            
            document.getElementById('lastUpdate').textContent = `Last update: ${new Date(result.timestamp).toLocaleTimeString()}`;
            document.getElementById('cloudStatus').innerHTML = '<i class="fas fa-check-circle"></i> ThingSpeak Connected';
            document.getElementById('cloudStatus').style.color = '#10b981';
            document.getElementById('onlineStatus').textContent = 'Online';
        } else {
            console.error('Failed to fetch status:', result.error);
            document.getElementById('cloudStatus').innerHTML = '<i class="fas fa-exclamation-triangle"></i> Connection Error';
            document.getElementById('cloudStatus').style.color = '#ef4444';
            useDemoData();
        }
    } catch (error) {
        console.error('Error fetching medicine status:', error);
        document.getElementById('cloudStatus').innerHTML = '<i class="fas fa-exclamation-triangle"></i> Connection Error';
        document.getElementById('cloudStatus').style.color = '#ef4444';
        useDemoData();
    }
}

async function saveScheduleToCloud() {
    try {
        const schedules = medicines.map(med => ({
            id: med.id,
            morning: med.morning,
            evening: med.evening
        }));
        
        const response = await fetch('/api/thingspeak/write', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ schedules })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showToast('✅ Schedule saved to ThingSpeak!', 'success');
            addTimelineEvent('success', 'Schedule Updated', `New times saved`);
            return true;
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        console.error('Error saving schedule:', error);
        showToast('❌ Failed to save to cloud', 'error');
        return false;
    }
}

async function fetchEmergencyContacts() {
    try {
        const response = await fetch('/api/contacts');
        const result = await response.json();
        if (result.success) {
            emergencyContacts = result.contacts;
            renderContacts();
        }
    } catch (error) {
        console.error('Error fetching contacts:', error);
    }
}

async function fetchAlertHistory() {
    try {
        const response = await fetch('/api/alerts');
        const result = await response.json();
        if (result.success) {
            alertHistory = result.alerts;
            if (alertHistory.length > 0) {
                const timeline = document.getElementById('missedAlerts');
                if (timeline) {
                    timeline.innerHTML = '';
                    alertHistory.slice(-10).reverse().forEach(alert => {
                        addTimelineEvent(alert.type, alert.title, alert.description, new Date(alert.timestamp));
                    });
                }
            }
        }
    } catch (error) {
        console.error('Error fetching alerts:', error);
    }
}

async function checkSystemHealth() {
    try {
        const response = await fetch('/api/health');
        const result = await response.json();
        if (result.status === 'healthy') {
            document.getElementById('wifiSignal').textContent = `WiFi: ${result.thingspeak.connected ? 'Connected' : 'Disconnected'}`;
        }
    } catch (error) {
        console.error('Error checking health:', error);
    }
}

// ==================== UI RENDER FUNCTIONS ====================
function renderContacts() {
    const list = document.getElementById('contactsList');
    if (!list) return;
    
    list.innerHTML = '';
    
    if (emergencyContacts.length === 0) {
        list.innerHTML = '<div style="text-align:center; padding:10px; color:#999;">No contacts added</div>';
        return;
    }
    
    emergencyContacts.forEach((contact, i) => {
        const item = document.createElement('div');
        item.className = 'contact-item';
        item.innerHTML = `
            <i class="fas fa-ambulance"></i>
            <div class="contact-info">
                <div class="contact-name">${contact.name}</div>
                <div class="contact-phone">${contact.phone} • ${contact.relation}</div>
            </div>
            <button class="edit-contact" onclick="editContact(${i})">
                <i class="fas fa-edit"></i>
            </button>
            <button class="delete-contact" onclick="deleteContact(${i})" title="Delete contact">
                <i class="fas fa-trash"></i>
            </button>
        `;
        list.appendChild(item);
    });
}

function renderScheduleGrid() {
    const grid = document.getElementById('scheduleGrid');
    if (!grid) return;
    
    grid.innerHTML = '';
    
    medicines.forEach(med => {
        const item = document.createElement('div');
        item.className = 'schedule-item';
        item.innerHTML = `
            <h4>${med.name}</h4>
            <div class="time-input-group">
                <label>Morning:</label>
                <input type="time" id="morning-${med.id}" value="${med.morning}">
            </div>
            <div class="time-input-group">
                <label>Evening:</label>
                <input type="time" id="evening-${med.id}" value="${med.evening}">
            </div>
        `;
        grid.appendChild(item);
    });
}

// ==================== SUMMARY CARDS ====================
function updateSummaryCards() {
    const present = medicines.filter(m => m.irStatus === 0).length;
    const missing = medicines.filter(m => m.irStatus === 1).length;
    
    document.getElementById('takenToday').textContent = `${present}/4`;
    document.getElementById('activeAlerts').textContent = missing;
    document.getElementById('nextDose').textContent = findNextDose();
    document.getElementById('medicinesCount').textContent = `${present}/4`;
}

function findNextDose() {
    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    let next = null;
    let minDiff = Infinity;
    
    medicines.forEach(med => {
        if (!selectedBoxes.includes(med.id.toString())) return;
        if (med.irStatus === 1) return;
        
        const [mHour, mMin] = med.morning.split(':').map(Number);
        const morningMins = mHour * 60 + mMin;
        
        if (morningMins > currentTime && morningMins - currentTime < minDiff) {
            minDiff = morningMins - currentTime;
            next = med.morning;
        }
        
        const [eHour, eMin] = med.evening.split(':').map(Number);
        const eveningMins = eHour * 60 + eMin;
        
        if (eveningMins > currentTime && eveningMins - currentTime < minDiff) {
            minDiff = eveningMins - currentTime;
            next = med.evening;
        }
    });
    
    return next || 'No more doses today';
}

// ==================== BOX SELECTION ====================
function toggleAllBoxes() {
    const selectAll = document.getElementById('selectAll');
    const boxes = document.querySelectorAll('.box-checkbox');
    boxes.forEach(box => box.checked = selectAll.checked);
    updateBoxSelection();
}

function updateBoxSelection() {
    selectedBoxes = [];
    document.querySelectorAll('.box-checkbox:checked').forEach(box => {
        selectedBoxes.push(box.id.replace('box', ''));
    });
    document.getElementById('selectAll').checked = selectedBoxes.length === 4;
    updateSummaryCards();
}

// ==================== SCHEDULE FUNCTIONS ====================
async function saveSchedule() {
    medicines.forEach(med => {
        const morningInput = document.getElementById(`morning-${med.id}`);
        const eveningInput = document.getElementById(`evening-${med.id}`);
        if (morningInput) med.morning = morningInput.value;
        if (eveningInput) med.evening = eveningInput.value;
    });
    
    await saveScheduleToCloud();
    updateMedicineCardsOnly();
    updateSummaryCards();
}

function resetSchedule() {
    const defaults = [
        { morning: '08:00', evening: '20:00' },
        { morning: '09:00', evening: '21:00' },
        { morning: '10:00', evening: '22:00' },
        { morning: '11:00', evening: '23:00' }
    ];
    
    medicines.forEach((med, i) => {
        med.morning = defaults[i].morning;
        med.evening = defaults[i].evening;
    });
    
    renderScheduleGrid();
    saveScheduleToCloud();
    showToast('Schedule reset to defaults', 'success');
}

// ==================== TIMELINE FUNCTIONS ====================
function addTimelineEvent(type, title, description, time = new Date()) {
    const timeline = document.getElementById('missedAlerts');
    if (!timeline) return;
    
    if (timeline.children.length === 1 && timeline.children[0].classList.contains('info')) {
        timeline.innerHTML = '';
    }
    
    const timeStr = time.toLocaleTimeString();
    const event = document.createElement('div');
    event.className = `timeline-item ${type}`;
    event.innerHTML = `
        <div class="timeline-icon">
            <i class="fas fa-${type === 'warning' ? 'exclamation-triangle' : type === 'danger' ? 'exclamation-circle' : 'check-circle'}"></i>
        </div>
        <div class="timeline-content">
            <div class="timeline-title">${title}</div>
            <div class="timeline-description">${description}</div>
            <div class="timeline-time">${timeStr}</div>
        </div>
    `;
    
    timeline.insertBefore(event, timeline.firstChild);
    while (timeline.children.length > 20) timeline.removeChild(timeline.lastChild);
}

async function clearAlerts() {
    try {
        await fetch('/api/alerts', { method: 'DELETE' });
        const timeline = document.getElementById('missedAlerts');
        timeline.innerHTML = `<div class="timeline-item info"><i class="fas fa-info-circle"></i><span>No alerts</span></div>`;
        showToast('Alerts cleared', 'success');
    } catch (error) {
        console.error('Error clearing alerts:', error);
    }
}

// ==================== EMERGENCY FUNCTIONS ====================
async function triggerEmergency() {
    if (confirm('🚨 EMERGENCY MODE\n\nAre you sure you want to trigger emergency alert?')) {
        try {
            const response = await fetch('/api/emergency', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason: 'Manual trigger from web dashboard' })
            });
            const result = await response.json();
            
            if (result.success) {
                const modal = document.getElementById('emergencyModal');
                document.getElementById('emergencyTime').textContent = `Triggered at: ${new Date().toLocaleTimeString()}`;
                modal.classList.add('show');
                addTimelineEvent('danger', 'EMERGENCY TRIGGERED', 'All contacts notified');
                showToast('🚨 Emergency alert sent!', 'warning');
            }
        } catch (error) {
            console.error('Error triggering emergency:', error);
            showToast('Failed to send emergency alert', 'error');
        }
    }
}

function acknowledgeEmergency() {
    document.getElementById('emergencyModal').classList.remove('show');
    addTimelineEvent('success', 'Emergency Resolved', 'Acknowledged by user');
    showToast('Emergency resolved', 'success');
}

// ==================== CONTACT FUNCTIONS ====================
function addContact() {
    const modal = document.getElementById('contactModal');
    document.getElementById('contactForm').reset();
    document.getElementById('contactForm').onsubmit = async (e) => {
        e.preventDefault();
        const newContact = {
            name: document.getElementById('contactName').value,
            phone: document.getElementById('contactPhone').value,
            relation: document.getElementById('contactRelation').value
        };
        
        try {
            const response = await fetch('/api/contacts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newContact)
            });
            const result = await response.json();
            if (result.success) {
                await fetchEmergencyContacts();
                closeModal('contactModal');
                showToast('Contact added successfully', 'success');
            }
        } catch (error) {
            console.error('Error adding contact:', error);
            showToast('Failed to add contact', 'error');
        }
    };
    modal.classList.add('show');
}

function editContact(index) {
    const contact = emergencyContacts[index];
    const modal = document.getElementById('contactModal');
    
    document.getElementById('contactName').value = contact.name;
    document.getElementById('contactPhone').value = contact.phone;
    document.getElementById('contactRelation').value = contact.relation;
    
    document.getElementById('contactForm').onsubmit = async (e) => {
        e.preventDefault();
        const updatedContact = {
            ...contact,
            name: document.getElementById('contactName').value,
            phone: document.getElementById('contactPhone').value,
            relation: document.getElementById('contactRelation').value
        };
        
        try {
            const response = await fetch('/api/contacts', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedContact)
            });
            const result = await response.json();
            if (result.success) {
                await fetchEmergencyContacts();
                closeModal('contactModal');
                showToast('Contact updated successfully', 'success');
            }
        } catch (error) {
            console.error('Error updating contact:', error);
            showToast('Failed to update contact', 'error');
        }
    };
    modal.classList.add('show');
}

async function deleteContact(index) {
    if (confirm('Are you sure you want to delete this contact?')) {
        const contact = emergencyContacts[index];
        try {
            const response = await fetch(`/api/contacts?id=${contact.id}`, {
                method: 'DELETE'
            });
            const result = await response.json();
            if (result.success) {
                await fetchEmergencyContacts();
                renderContacts();
                showToast('Contact deleted successfully', 'success');
            } else {
                showToast('Failed to delete contact', 'error');
            }
        } catch (error) {
            console.error('Error deleting contact:', error);
            showToast('Error deleting contact', 'error');
        }
    }
}

// ==================== UTILITY FUNCTIONS ====================
function useDemoData() {
    medicines.forEach(med => {
        med.irStatus = Math.random() > 0.5 ? 0 : 1;
    });
    updateMedicineCardsOnly();
    updateSummaryCards();
    document.getElementById('lastUpdate').textContent = `Last update: ${new Date().toLocaleTimeString()} (Demo)`;
}

function refreshData() {
    // This now refreshes ONLY medicine status
    showToast('Refreshing medicine status...', 'info');
    refreshMedicineStatusOnly();
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function exportData() {
    const data = {
        exportTime: new Date().toISOString(),
        medicines: medicines.map(m => ({ id: m.id, name: m.name, irStatus: m.irStatus, morning: m.morning, evening: m.evening })),
        emergencyContacts: emergencyContacts,
        alertHistory: alertHistory
    };
    const dataStr = JSON.stringify(data, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = `mediremind-export-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    showToast('Data exported successfully', 'success');
}

function showProfile() { showToast('Profile section coming soon', 'info'); }
function showSettings() { showToast('Settings section coming soon', 'info'); }
function showMedicineDetails() { 
    const present = medicines.filter(m => m.irStatus === 0).length;
    showToast(`Present: ${present}, Missing: ${4 - present}`, 'info');
}
function showMissedDetails() { 
    const missing = medicines.filter(m => m.irStatus === 1);
    showToast(`Missing: ${missing.map(m => m.name).join(', ') || 'None'}`, 'info');
}
function showNextDose() { showToast(`Next dose: ${document.getElementById('nextDose').textContent}`, 'info'); }
function showBoxStatus() { showToast(`${medicines.filter(m => m.irStatus === 0).length} boxes have medicine`, 'info'); }

// ==================== EXPORT FUNCTIONS ====================
window.toggleAllBoxes = toggleAllBoxes;
window.updateBoxSelection = updateBoxSelection;
window.saveSchedule = saveSchedule;
window.resetSchedule = resetSchedule;
window.triggerEmergency = triggerEmergency;
window.acknowledgeEmergency = acknowledgeEmergency;
window.addContact = addContact;
window.editContact = editContact;
window.deleteContact = deleteContact;
window.clearAlerts = clearAlerts;
window.refreshData = refreshData;
window.closeModal = closeModal;
window.exportData = exportData;
window.showProfile = showProfile;
window.showSettings = showSettings;
window.showMedicineDetails = showMedicineDetails;
window.showMissedDetails = showMissedDetails;
window.showNextDose = showNextDose;
window.showBoxStatus = showBoxStatus;
window.logout = logout;