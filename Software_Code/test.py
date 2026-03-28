from flask import Flask, jsonify
import requests
import time
import threading

app = Flask(__name__)

# ===== THINGSPEAK CONFIG =====
CHANNEL_ID = "3293733"
READ_API_KEY = "S0H2EWRJPXX1PWKB"

URL = f"https://api.thingspeak.com/channels/{CHANNEL_ID}/feeds/last.json?api_key={READ_API_KEY}"

# ===== STATUS MAP =====
STATUS_MAP = {
    "0": "TAKEN",
    "1": "ALERT",
    "2": "REMINDER",
    "3": "MISSED"
}

# ===== FUNCTION TO FETCH DATA =====
def fetch_data():
    try:
        response = requests.get(URL)
        data = response.json()

        f1 = str(data.get("field1", "N/A"))
        f2 = str(data.get("field2", "N/A"))
        f3 = str(data.get("field3", "N/A"))
        f4 = str(data.get("field4", "N/A"))

        print("\n===== MEDICINE STATUS =====")
        print("Medicine 1:", STATUS_MAP.get(f1, f1))
        print("Medicine 2:", STATUS_MAP.get(f2, f2))
        print("Medicine 3:", STATUS_MAP.get(f3, f3))
        print("Medicine 4:", STATUS_MAP.get(f4, f4))
        print("===========================\n")

        return {
            "medicine1": STATUS_MAP.get(f1, f1),
            "medicine2": STATUS_MAP.get(f2, f2),
            "medicine3": STATUS_MAP.get(f3, f3),
            "medicine4": STATUS_MAP.get(f4, f4),
        }

    except Exception as e:
        print("Error:", e)
        return {"error": str(e)}

# ===== BACKGROUND LOOP =====
def auto_fetch():
    while True:
        fetch_data()
        time.sleep(15)  # ThingSpeak safe interval

# ===== API ROUTE =====
@app.route("/status")
def status():
    return jsonify(fetch_data())

# ===== MAIN =====
if __name__ == "__main__":
    # Start background thread
    thread = threading.Thread(target=auto_fetch)
    thread.daemon = True
    thread.start()

    # Run Flask server
    app.run(debug=True, port=5000)