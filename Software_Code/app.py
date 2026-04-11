from flask import Flask, send_from_directory, request, jsonify, session
from flask_cors import CORS
import requests
import json
import os
from datetime import datetime
import hashlib
import time
from dotenv import load_dotenv
from twilio.rest import Client

# Load environment variables from .env file
load_dotenv()

app = Flask(__name__, static_folder='static')
app.secret_key = 'your-secret-key-here-change-in-production'
CORS(app)

# ==================== TWILIO CONFIGURATION ====================
TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN")
TWILIO_PHONE_NUMBER = os.environ.get("TWILIO_PHONE_NUMBER")

# Check if Twilio is configured
TWILIO_CONFIGURED = TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER

if TWILIO_CONFIGURED:
    print("✓ Twilio configured successfully")
else:
    print("⚠️ Twilio not configured. SMS alerts will be disabled.")
    print("   Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in .env file")

# ==================== THINGSPEAK CONFIGURATION ====================
THINGSPEAK_CONFIG = {
    'channel_id': 3293733,
    'write_api_key': 'U2GVA9FH18H4ERJS',
    'read_api_key': 'S0H2EWRJPXX1PWKB',
    'api_url': 'https://api.thingspeak.com'
}

# ==================== USER DATABASE ====================
USERS_FILE = 'users.json'

def load_users():
    if os.path.exists(USERS_FILE):
        with open(USERS_FILE, 'r') as f:
            return json.load(f)
    return {}

def save_users(users):
    with open(USERS_FILE, 'w') as f:
        json.dump(users, f, indent=2)

users = load_users()

# Add default demo user if no users exist
if not users:
    users['demo@example.com'] = {
        'email': 'demo@example.com',
        'firstName': 'Demo',
        'lastName': 'User',
        'phone': '+1 234 567 8900',
        'password': hashlib.sha256('demo123'.encode()).hexdigest(),
        'created_at': datetime.now().isoformat()
    }
    save_users(users)
    print("✓ Demo user created: demo@example.com / demo123")

# ==================== ROUTES ====================
@app.route('/')
def index():
    """Serve main dashboard"""
    if 'user_id' not in session:
        return send_from_directory('static', 'login.html')
    return send_from_directory('static', 'index.html')

@app.route('/static/<path:filename>')
def serve_static(filename):
    """Serve static files"""
    return send_from_directory('static', filename)

@app.route('/api/login', methods=['POST'])
def api_login():
    """Login API"""
    try:
        data = request.get_json()
        email = data.get('email')
        password = data.get('password')
        
        print(f"Login attempt: {email}")
        
        hashed_password = hashlib.sha256(password.encode()).hexdigest()
        
        if email in users and users[email]['password'] == hashed_password:
            # Get user data and ensure firstName and lastName are set
            user = users[email].copy()
            
            # Make sure firstName and lastName exist
            if 'firstName' not in user or not user['firstName']:
                if 'fullName' in user and user['fullName']:
                    name_parts = user['fullName'].split()
                    user['firstName'] = name_parts[0]
                    user['lastName'] = ' '.join(name_parts[1:]) if len(name_parts) > 1 else ''
                else:
                    user['firstName'] = user.get('fullName', 'User')
                    user['lastName'] = ''
            
            session['user_id'] = email
            session['user'] = user
            
            print(f"✓ Login successful: {email}")
            print(f"  User: {user['firstName']} {user['lastName']}")
            return jsonify({'success': True, 'user': user})
        else:
            print(f"✗ Login failed: {email}")
            return jsonify({'success': False, 'error': 'Invalid email or password'})
    except Exception as e:
        print(f"✗ Login error: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/register', methods=['POST'])
def api_register():
    """Register API with all fields"""
    try:
        data = request.get_json()
        email = data.get('email')
        password = data.get('password')
        
        print(f"Register attempt: {email}")
        print(f"Received data: {data}")
        
        if email in users:
            return jsonify({'success': False, 'error': 'Email already registered'})
        
        # Store all user data - make sure firstName and lastName are set properly
        users[email] = {
            'email': email,
            'password': hashlib.sha256(password.encode()).hexdigest(),
            'fullName': data.get('fullName', ''),
            'firstName': data.get('fullName', '').split()[0] if data.get('fullName') else 'User',
            'lastName': ' '.join(data.get('fullName', '').split()[1:]) if data.get('fullName') and len(data.get('fullName', '').split()) > 1 else '',
            'dob': data.get('dob', ''),
            'age': data.get('age', ''),
            'gender': data.get('gender', ''),
            'weight': data.get('weight', ''),
            'height': data.get('height', ''),
            'phone': data.get('phone', ''),
            'emergencyContact': data.get('emergencyContact', ''),
            'state': data.get('state', ''),
            'address': data.get('address', ''),
            'medicalConditions': data.get('medicalConditions', []),
            'severity': data.get('severity', ''),
            'created_at': datetime.now().isoformat()
        }
        save_users(users)
        
        print(f"✓ User registered: {email}")
        print(f"  Name: {users[email]['fullName']}")
        return jsonify({'success': True, 'message': 'Account created successfully'})
    except Exception as e:
        print(f"✗ Register error: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/logout', methods=['POST'])
def api_logout():
    """Logout API"""
    session.clear()
    return jsonify({'success': True})

@app.route('/api/check-auth')
def check_auth():
    """Check if user is logged in"""
    if 'user_id' in session:
        user = session.get('user', {}).copy()
        # Ensure firstName is set
        if 'firstName' not in user or not user['firstName']:
            if 'fullName' in user and user['fullName']:
                name_parts = user['fullName'].split()
                user['firstName'] = name_parts[0]
                user['lastName'] = ' '.join(name_parts[1:]) if len(name_parts) > 1 else ''
            else:
                user['firstName'] = user.get('email', 'User').split('@')[0]
                user['lastName'] = ''
        return jsonify({'authenticated': True, 'user': user})
    return jsonify({'authenticated': False})

# ==================== THINGSPEAK API PROXY ====================
@app.route('/api/thingspeak/read')
def thingspeak_read():
    """Read latest data from ThingSpeak"""
    try:
        print("📡 Reading from ThingSpeak...")
        url = f"{THINGSPEAK_CONFIG['api_url']}/channels/{THINGSPEAK_CONFIG['channel_id']}/feeds/last.json"
        params = {'api_key': THINGSPEAK_CONFIG['read_api_key']}
        
        response = requests.get(url, params=params, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            print(f"✓ ThingSpeak read successful: Field1={data.get('field1')}, Field2={data.get('field2')}, Field3={data.get('field3')}, Field4={data.get('field4')}")
            return jsonify({
                'success': True,
                'data': data,
                'timestamp': datetime.now().isoformat()
            })
        else:
            print(f"✗ ThingSpeak error: {response.status_code}")
            return jsonify({
                'success': False,
                'error': f'ThingSpeak error: {response.status_code}'
            }), response.status_code
            
    except Exception as e:
        print(f"✗ ThingSpeak connection error: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/thingspeak/write', methods=['POST'])
def thingspeak_write():
    """Write schedule to ThingSpeak"""
    try:
        data = request.get_json()
        schedules = data.get('schedules', [])
        
        print(f"📝 Writing schedule to ThingSpeak: {schedules}")
        
        url = f"{THINGSPEAK_CONFIG['api_url']}/update"
        params = {'api_key': THINGSPEAK_CONFIG['write_api_key']}
        
        for i, schedule in enumerate(schedules):
            morning_num = int(schedule['morning'].replace(':', ''))
            evening_num = int(schedule['evening'].replace(':', ''))
            encoded = (morning_num * 10000) + evening_num
            params[f'field{i+5}'] = encoded
            print(f"  Medicine {i+1}: {schedule['morning']} / {schedule['evening']} -> {encoded}")
        
        response = requests.get(url, params=params, timeout=10)
        
        if response.status_code == 200 and response.text:
            print(f"✓ Schedule saved to ThingSpeak, entry: {response.text}")
            return jsonify({
                'success': True,
                'message': 'Schedule saved to ThingSpeak',
                'entry_id': response.text
            })
        else:
            print(f"✗ Failed to save schedule: {response.status_code}")
            return jsonify({
                'success': False,
                'error': 'Failed to save to ThingSpeak'
            }), 500
            
    except Exception as e:
        print(f"✗ Error saving schedule: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/medicines/status')
def get_medicines_status():
    """Get current medicine status from ThingSpeak"""
    try:
        print("📡 Fetching medicine status from ThingSpeak...")
        url = f"{THINGSPEAK_CONFIG['api_url']}/channels/{THINGSPEAK_CONFIG['channel_id']}/feeds/last.json"
        params = {'api_key': THINGSPEAK_CONFIG['read_api_key']}
        
        response = requests.get(url, params=params, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            print(f"✓ Raw ThingSpeak data: {data}")
            
            medicines = []
            for i in range(1, 5):
                status = int(data.get(f'field{i}', -1))
                medicines.append({
                    'id': i,
                    'name': f'Medicine {chr(64 + i)}',
                    'irStatus': status if status != -1 else 0,
                    'morning': '',
                    'evening': ''
                })
            
            # Get schedule from fields 5-8
            for i in range(5, 9):
                schedule_value = data.get(f'field{i}', 0)
                if schedule_value:
                    med_index = i - 5
                    try:
                        schedule_value = int(schedule_value)
                        morning_encoded = schedule_value // 10000
                        evening_encoded = schedule_value % 10000
                        
                        morning_hour = morning_encoded // 100
                        morning_minute = morning_encoded % 100
                        evening_hour = evening_encoded // 100
                        evening_minute = evening_encoded % 100
                        
                        medicines[med_index]['morning'] = f"{morning_hour:02d}:{morning_minute:02d}"
                        medicines[med_index]['evening'] = f"{evening_hour:02d}:{evening_minute:02d}"
                        print(f"  Medicine {med_index+1} schedule: {medicines[med_index]['morning']} / {medicines[med_index]['evening']}")
                    except:
                        print(f"  Error parsing schedule for medicine {med_index+1}")
            
            return jsonify({
                'success': True,
                'medicines': medicines,
                'timestamp': data.get('created_at', datetime.now().isoformat())
            })
        else:
            print(f"✗ ThingSpeak error: {response.status_code}")
            return jsonify({
                'success': False,
                'error': f'Failed to fetch data from ThingSpeak: {response.status_code}'
            }), 500
            
    except Exception as e:
        print(f"✗ Error fetching medicines: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

# ==================== EMERGENCY CONTACTS API ====================
CONTACTS_FILE = 'contacts.json'

def load_contacts():
    if os.path.exists(CONTACTS_FILE):
        with open(CONTACTS_FILE, 'r') as f:
            return json.load(f)
    return []

def save_contacts(contacts):
    with open(CONTACTS_FILE, 'w') as f:
        json.dump(contacts, f, indent=2)

@app.route('/api/contacts', methods=['GET', 'POST', 'PUT', 'DELETE'])
def manage_contacts():
    if request.method == 'GET':
        contacts = load_contacts()
        return jsonify({'success': True, 'contacts': contacts})
    
    elif request.method == 'POST':
        contacts = load_contacts()
        new_contact = request.get_json()
        new_contact['id'] = len(contacts) + 1
        contacts.append(new_contact)
        save_contacts(contacts)
        return jsonify({'success': True, 'contact': new_contact})
    
    elif request.method == 'PUT':
        contacts = load_contacts()
        updated_contact = request.get_json()
        for i, contact in enumerate(contacts):
            if contact.get('id') == updated_contact.get('id'):
                contacts[i] = updated_contact
                save_contacts(contacts)
                return jsonify({'success': True, 'contact': updated_contact})
        return jsonify({'success': False, 'error': 'Contact not found'}), 404
    
    elif request.method == 'DELETE':
        contact_id = request.args.get('id', type=int)
        contacts = load_contacts()
        contacts = [c for c in contacts if c.get('id') != contact_id]
        save_contacts(contacts)
        return jsonify({'success': True})

# ==================== ALERT HISTORY API ====================
ALERTS_FILE = 'alerts.json'

def load_alerts():
    if os.path.exists(ALERTS_FILE):
        with open(ALERTS_FILE, 'r') as f:
            return json.load(f)
    return []

def save_alerts(alerts):
    with open(ALERTS_FILE, 'w') as f:
        json.dump(alerts, f, indent=2)

@app.route('/api/alerts', methods=['GET', 'POST', 'DELETE'])
def manage_alerts():
    if request.method == 'GET':
        alerts = load_alerts()
        return jsonify({'success': True, 'alerts': alerts[-50:]})
    
    elif request.method == 'POST':
        alerts = load_alerts()
        new_alert = request.get_json()
        new_alert['timestamp'] = datetime.now().isoformat()
        alerts.append(new_alert)
        save_alerts(alerts)
        return jsonify({'success': True, 'alert': new_alert})
    
    elif request.method == 'DELETE':
        save_alerts([])
        return jsonify({'success': True})

# ==================== EMERGENCY TRIGGER WITH TWILIO ====================
@app.route('/api/emergency', methods=['POST'])
def trigger_emergency():
    try:
        data = request.get_json()
        reason = data.get('reason', 'Manual trigger')
        
        contacts = load_contacts()
        
        # Log emergency to alerts.json
        alerts = load_alerts()
        alerts.append({
            'type': 'danger',
            'title': 'EMERGENCY TRIGGERED',
            'description': f'Reason: {reason}',
            'timestamp': datetime.now().isoformat()
        })
        save_alerts(alerts)
        
        print(f"\n🚨 EMERGENCY TRIGGERED: {reason}")
        
        # Prepare emergency message
        message_body = f"🚨 EMERGENCY ALERT from MediRemind\nPatient: {session.get('user', {}).get('fullName', 'Unknown')}\nReason: {reason}\nTime: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\nPlease check on the patient immediately!"
        
        # Send SMS using Twilio if configured
        sms_sent = False
        if TWILIO_CONFIGURED and contacts:
            try:
                client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
                
                for contact in contacts:
                    try:
                        # Ensure phone number has proper format (add + if missing)
                        phone_number = contact['phone']
                        if not phone_number.startswith('+'):
                            phone_number = '+91' + phone_number
                        
                        message = client.messages.create(
                            body=message_body,
                            from_=TWILIO_PHONE_NUMBER,
                            to=phone_number
                        )
                        print(f"  ✓ SMS sent to {contact['name']} ({contact['phone']}), SID: {message.sid}")
                        sms_sent = True
                    except Exception as e:
                        print(f"  ✗ Failed to send SMS to {contact['phone']}: {str(e)}")
                        
            except Exception as e:
                print(f"  ✗ Twilio client error: {str(e)}")
        else:
            if not TWILIO_CONFIGURED:
                print("  ⚠️ Twilio not configured. SMS not sent.")
            if not contacts:
                print("  ⚠️ No emergency contacts found.")
        
        # Log to console (for demo)
        for contact in contacts:
            print(f"  📱 Would notify: {contact['name']} ({contact['phone']})")
        
        return jsonify({
            'success': True,
            'message': 'Emergency alert sent',
            'contacts_notified': len(contacts),
            'sms_sent': sms_sent
        })
        
    except Exception as e:
        print(f"✗ Emergency error: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

# ==================== HEALTH CHECK ====================
@app.route('/api/health')
def health_check():
    thingspeak_online = False
    try:
        url = f"{THINGSPEAK_CONFIG['api_url']}/channels/{THINGSPEAK_CONFIG['channel_id']}/feeds/last.json"
        params = {'api_key': THINGSPEAK_CONFIG['read_api_key']}
        response = requests.get(url, params=params, timeout=5)
        thingspeak_online = response.status_code == 200
    except:
        pass
    
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'thingspeak': {
            'connected': thingspeak_online,
            'channel_id': THINGSPEAK_CONFIG['channel_id']
        },
        'twilio': {
            'configured': TWILIO_CONFIGURED
        }
    })

# ==================== RUN SERVER ====================
if __name__ == '__main__':
    if not os.path.exists(USERS_FILE):
        save_users({})
    if not os.path.exists(CONTACTS_FILE):
        save_contacts([])
    if not os.path.exists(ALERTS_FILE):
        save_alerts([])
    
    print("\n╔════════════════════════════════════════════╗")
    print("║   Medicine Reminder Flask Server          ║")
    print("║   Running on http://localhost:5000        ║")
    print("╚════════════════════════════════════════════╝")
    print("\n📡 ThingSpeak Configuration:")
    print(f"   Channel ID: {THINGSPEAK_CONFIG['channel_id']}")
    print(f"   API URL: {THINGSPEAK_CONFIG['api_url']}")
    print("\n📱 Twilio Configuration:")
    if TWILIO_CONFIGURED:
        print(f"   ✓ Twilio configured")
        print(f"   Phone Number: {TWILIO_PHONE_NUMBER}")
    else:
        print("   ⚠️ Twilio not configured. SMS alerts disabled.")
        print("   To enable, create a .env file with:")
        print("   TWILIO_ACCOUNT_SID=your_sid")
        print("   TWILIO_AUTH_TOKEN=your_token")
        print("   TWILIO_PHONE_NUMBER=+your_twilio_number")
    print("\n👤 Demo User Credentials:")
    print("   Email: demo@example.com")
    print("   Password: demo123")
    print("\n" + "="*50 + "\n")
    
    app.run(debug=True, host='0.0.0.0', port=5000)