/*
 * ESP32 Medicine Reminder System - Reads Schedule Every 1 Minute
 * Checks ThingSpeak Fields 5-8 every 60 seconds for schedule updates
 */

#include <WiFi.h>
#include <ThingSpeak.h>
#include <time.h>

// ==================== CONFIGURATION ====================
const char* ssid = "ABCD";
const char* password = "123456789";

// ThingSpeak Configuration
unsigned long channelID = 3293733;
const char* writeAPIKey = "U2GVA9FH18H4ERJS";
const char* readAPIKey = "S0H2EWRJPXX1PWKB";

// Pin Definitions
const int IR_PINS[4] = {14, 27, 26, 25};  // IR Sensors
const int LED_PINS[4] = {15, 2, 5, 19};   // LEDs
const int BUZZER_PIN = 13;                 // Buzzer

// ==================== DATA STRUCTURES ====================
struct Medicine {
  int id;
  String name;
  int morningHour;
  int morningMinute;
  int eveningHour;
  int eveningMinute;
  bool takenMorning;
  bool takenEvening;
  bool alertActive;
  unsigned long alertStartTime;
  bool reminderSent;
  bool missedAlertSent;
  bool ledBlinking;
  unsigned long lastBlinkTime;
  bool ledState;
  int irStatus;
  bool scheduleLoaded;
  bool alertTriggeredMorning;
  bool alertTriggeredEvening;
};

Medicine medicines[4] = {
  {1, "Medicine A", 0, 0, 0, 0, false, false, false, 0, false, false, false, 0, false, 0, false, false, false},
  {2, "Medicine B", 0, 0, 0, 0, false, false, false, 0, false, false, false, 0, false, 0, false, false, false},
  {3, "Medicine C", 0, 0, 0, 0, false, false, false, 0, false, false, false, 0, false, 0, false, false, false},
  {4, "Medicine D", 0, 0, 0, 0, false, false, false, 0, false, false, false, 0, false, 0, false, false, false}
};

// System Variables
WiFiClient client;
unsigned long lastThingSpeakSend = 0;
unsigned long lastScheduleCheck = 0;
unsigned long lastTimeCheck = 0;

// Timing Constants
const unsigned long THINGSPEAK_INTERVAL = 15000;   // 15 seconds - send IR status
const unsigned long SCHEDULE_CHECK_INTERVAL = 60000; // 60 seconds - check schedule (CHANGED to 1 minute)
const unsigned long ALERT_DURATION = 30000;
const unsigned long REMINDER_DELAY = 300000;
const unsigned long MISSED_DELAY = 600000;
const unsigned long LED_BLINK_INTERVAL = 500;

// ==================== SETUP ====================
void setup() {
  Serial.begin(115200);
  Serial.println("\n\n╔════════════════════════════════════════════════╗");
  Serial.println("║   MEDICINE REMINDER SYSTEM - SCHEDULE CHECK  ║");
  Serial.println("║   Reading Schedule from ThingSpeak Every 1 Min ║");
  Serial.println("╚════════════════════════════════════════════════╝\n");
  
  // Initialize pins with test
  Serial.println("Testing LEDs...");
  for(int i = 0; i < 4; i++) {
    pinMode(IR_PINS[i], INPUT);
    pinMode(LED_PINS[i], OUTPUT);
    digitalWrite(LED_PINS[i], LOW);
    
    digitalWrite(LED_PINS[i], HIGH);
    delay(200);
    digitalWrite(LED_PINS[i], LOW);
    delay(100);
    Serial.printf("  LED %d test OK\n", i+1);
    
    medicines[i].irStatus = (digitalRead(IR_PINS[i]) == HIGH) ? 1 : 0;
    medicines[i].ledState = LOW;
  }
  
  // Test buzzer
  Serial.println("Testing Buzzer...");
  for(int i = 0; i < 2; i++) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(200);
    digitalWrite(BUZZER_PIN, LOW);
    delay(100);
  }
  Serial.println("✓ All hardware tested OK\n");
  
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  
  // Connect WiFi
  connectToWiFi();
  
  // Initialize ThingSpeak
  ThingSpeak.begin(client);
  
  // Configure time
  configTime(19800, 0, "pool.ntp.org");
  Serial.print("Synchronizing time");
  int attempts = 0;
  while(time(nullptr) < 100000 && attempts < 30) {
    delay(100);
    Serial.print(".");
    attempts++;
  }
  Serial.println(attempts < 30 ? " ✓" : " ⚠");
  
  // Load schedule from ThingSpeak (initial load)
  loadScheduleFromThingSpeak();
  
  // Send initial IR status
  sendIRStatusToThingSpeak();
  
  Serial.println("\n✓ System Ready!");
  Serial.println("Schedule will be checked every 60 seconds");
  Serial.println("Waiting for scheduled times...\n");
  printSchedule();
}

// ==================== MAIN LOOP ====================
void loop() {
  unsigned long currentMillis = millis();
  
  // Get current time
  time_t now = time(nullptr);
  struct tm* timeinfo = localtime(&now);
  int currentHour = timeinfo->tm_hour;
  int currentMinute = timeinfo->tm_min;
  int currentSecond = timeinfo->tm_sec;
  
  // Read IR sensors
  for(int i = 0; i < 4; i++) {
    int irValue = digitalRead(IR_PINS[i]);
    int newStatus = (irValue == HIGH) ? 1 : 0;
    
    if(newStatus != medicines[i].irStatus) {
      medicines[i].irStatus = newStatus;
      if(newStatus == 0) {
        Serial.printf("📦 %s: Medicine PRESENT\n", medicines[i].name.c_str());
        if(medicines[i].alertActive) {
          medicines[i].alertActive = false;
          medicines[i].ledBlinking = false;
          digitalWrite(LED_PINS[i], LOW);
          digitalWrite(BUZZER_PIN, LOW);
          
          if(currentHour >= medicines[i].morningHour && currentHour < 12) {
            medicines[i].takenMorning = true;
          } else {
            medicines[i].takenEvening = true;
          }
          
          for(int b = 0; b < 3; b++) {
            digitalWrite(BUZZER_PIN, HIGH);
            delay(100);
            digitalWrite(BUZZER_PIN, LOW);
            delay(50);
          }
          Serial.printf("✓✓✓ %s: TAKEN! ✓✓✓\n", medicines[i].name.c_str());
        }
      } else {
        Serial.printf("⚠️ %s: MISSING\n", medicines[i].name.c_str());
      }
    }
  }
  
  // Check schedule for each medicine
  for(int i = 0; i < 4; i++) {
    if(!medicines[i].scheduleLoaded) continue;
    
    // Check morning dose
    if(!medicines[i].takenMorning && !medicines[i].alertActive && medicines[i].irStatus == 0) {
      if(currentHour == medicines[i].morningHour && currentMinute == medicines[i].morningMinute && !medicines[i].alertTriggeredMorning) {
        medicines[i].alertTriggeredMorning = true;
        startAlert(i, "morning");
        Serial.printf("\n🔔 ALERT: %s - Morning dose! (%02d:%02d)\n", 
                      medicines[i].name.c_str(), currentHour, currentMinute);
      }
    }
    
    if(medicines[i].alertTriggeredMorning && currentMinute != medicines[i].morningMinute) {
      medicines[i].alertTriggeredMorning = false;
    }
    
    // Check evening dose
    if(!medicines[i].takenEvening && !medicines[i].alertActive && medicines[i].irStatus == 0) {
      if(currentHour == medicines[i].eveningHour && currentMinute == medicines[i].eveningMinute && !medicines[i].alertTriggeredEvening) {
        medicines[i].alertTriggeredEvening = true;
        startAlert(i, "evening");
        Serial.printf("\n🔔 ALERT: %s - Evening dose! (%02d:%02d)\n", 
                      medicines[i].name.c_str(), currentHour, currentMinute);
      }
    }
    
    if(medicines[i].alertTriggeredEvening && currentMinute != medicines[i].eveningMinute) {
      medicines[i].alertTriggeredEvening = false;
    }
    
    if(medicines[i].alertActive) {
      handleAlert(i);
    }
  }
  
  // Update LEDs
  updateLEDs(currentMillis);
  
  // Send IR status to ThingSpeak every 15 seconds
  if(currentMillis - lastThingSpeakSend >= THINGSPEAK_INTERVAL) {
    lastThingSpeakSend = currentMillis;
    sendIRStatusToThingSpeak();
  }
  
  // IMPORTANT: Check for schedule updates EVERY 1 MINUTE
  if(currentMillis - lastScheduleCheck >= SCHEDULE_CHECK_INTERVAL) {
    lastScheduleCheck = currentMillis;
    Serial.println("\n⏰ Checking for schedule updates...");
    loadScheduleFromThingSpeak();
  }
  
  // Print time every minute
  static int lastMinute = -1;
  if(currentMinute != lastMinute) {
    lastMinute = currentMinute;
    Serial.printf("🕐 Time: %02d:%02d:%02d\n", currentHour, currentMinute, currentSecond);
  }
  
  delay(50);
}

// ==================== LED CONTROL FUNCTION ====================
void updateLEDs(unsigned long currentTime) {
  for(int i = 0; i < 4; i++) {
    if(medicines[i].ledBlinking) {
      if(currentTime - medicines[i].lastBlinkTime >= LED_BLINK_INTERVAL) {
        medicines[i].lastBlinkTime = currentTime;
        medicines[i].ledState = !medicines[i].ledState;
        digitalWrite(LED_PINS[i], medicines[i].ledState ? HIGH : LOW);
        
        static bool ledDebugPrinted[4] = {false, false, false, false};
        if(!ledDebugPrinted[i] && medicines[i].ledBlinking) {
          Serial.printf("💡 LED %d is now BLINKING\n", i+1);
          ledDebugPrinted[i] = true;
        }
      }
    } else {
      if(digitalRead(LED_PINS[i]) == HIGH) {
        digitalWrite(LED_PINS[i], LOW);
        medicines[i].ledState = LOW;
      }
      static bool ledDebugPrinted[4] = {false, false, false, false};
      ledDebugPrinted[i] = false;
    }
  }
}

// ==================== START ALERT ====================
void startAlert(int index, String doseTime) {
  medicines[index].alertActive = true;
  medicines[index].alertStartTime = millis();
  medicines[index].reminderSent = false;
  medicines[index].missedAlertSent = false;
  medicines[index].ledBlinking = true;
  medicines[index].ledState = HIGH;
  medicines[index].lastBlinkTime = millis();
  
  digitalWrite(LED_PINS[index], HIGH);
  
  Serial.printf("🔊 ALERT STARTED: %s - LED BLINKING\n", medicines[index].name.c_str());
}

// ==================== HANDLE ALERT ====================
void handleAlert(int index) {
  unsigned long elapsed = millis() - medicines[index].alertStartTime;
  
  if(elapsed <= ALERT_DURATION) {
    if((elapsed / 500) % 2 == 0) {
      digitalWrite(BUZZER_PIN, HIGH);
    } else {
      digitalWrite(BUZZER_PIN, LOW);
    }
  } else {
    digitalWrite(BUZZER_PIN, LOW);
    
    if(!medicines[index].reminderSent && elapsed > ALERT_DURATION + REMINDER_DELAY) {
      medicines[index].reminderSent = true;
      for(int b = 0; b < 2; b++) {
        digitalWrite(BUZZER_PIN, HIGH);
        delay(200);
        digitalWrite(BUZZER_PIN, LOW);
        delay(300);
      }
      Serial.printf("⏰ REMINDER: %s - 5 min overdue\n", medicines[index].name.c_str());
    }
    
    if(!medicines[index].missedAlertSent && elapsed > ALERT_DURATION + MISSED_DELAY) {
      medicines[index].missedAlertSent = true;
      medicines[index].alertActive = false;
      medicines[index].ledBlinking = false;
      digitalWrite(LED_PINS[index], LOW);
      digitalWrite(BUZZER_PIN, LOW);
      for(int b = 0; b < 5; b++) {
        digitalWrite(BUZZER_PIN, HIGH);
        delay(100);
        digitalWrite(BUZZER_PIN, LOW);
        delay(100);
      }
      Serial.printf("⚠️ MISSED: %s - 10 min overdue!\n", medicines[index].name.c_str());
    }
  }
}

// ==================== THINGSPEAK FUNCTIONS ====================
void sendIRStatusToThingSpeak() {
  if(WiFi.status() != WL_CONNECTED) return;
  
  for(int i = 0; i < 4; i++) {
    ThingSpeak.setField(i+1, medicines[i].irStatus);
  }
  
  int httpCode = ThingSpeak.writeFields(channelID, writeAPIKey);
  
  if(httpCode == 200) {
    static int count = 0;
    if(count++ % 4 == 0) {
      Serial.printf("✓ IR: [%d,%d,%d,%d]\n", medicines[0].irStatus, medicines[1].irStatus,
                    medicines[2].irStatus, medicines[3].irStatus);
    }
  } else if(httpCode != -401) {
    Serial.printf("✗ ThingSpeak Error: %d\n", httpCode);
  }
}

// ==================== LOAD SCHEDULE FROM THINGSPEAK ====================
void loadScheduleFromThingSpeak() {
  if(WiFi.status() != WL_CONNECTED) {
    Serial.println("  ⚠ WiFi not connected, cannot load schedule");
    return;
  }
  
  Serial.println("📡 Reading schedule from ThingSpeak Fields 5-8...");
  bool scheduleChanged = false;
  
  for(int i = 0; i < 4; i++) {
    long schedule = ThingSpeak.readLongField(channelID, i+5, readAPIKey);
    Serial.printf("   Field %d: %ld\n", i+5, schedule);
    
    if(schedule > 0 && schedule < 24002400) {
      int morningEncoded = schedule / 10000;
      int eveningEncoded = schedule % 10000;
      
      int newMorningHour = morningEncoded / 100;
      int newMorningMinute = morningEncoded % 100;
      int newEveningHour = eveningEncoded / 100;
      int newEveningMinute = eveningEncoded % 100;
      
      // Check if schedule changed
      if(medicines[i].morningHour != newMorningHour || 
         medicines[i].morningMinute != newMorningMinute ||
         medicines[i].eveningHour != newEveningHour ||
         medicines[i].eveningMinute != newEveningMinute) {
        scheduleChanged = true;
      }
      
      if(newMorningHour >= 0 && newMorningHour <= 23 && newMorningMinute >= 0 && newMorningMinute <= 59) {
        medicines[i].morningHour = newMorningHour;
        medicines[i].morningMinute = newMorningMinute;
      }
      if(newEveningHour >= 0 && newEveningHour <= 23 && newEveningMinute >= 0 && newEveningMinute <= 59) {
        medicines[i].eveningHour = newEveningHour;
        medicines[i].eveningMinute = newEveningMinute;
      }
      
      medicines[i].scheduleLoaded = true;
      Serial.printf("   ✅ %s: %02d:%02d / %02d:%02d\n",
                    medicines[i].name.c_str(),
                    medicines[i].morningHour, medicines[i].morningMinute,
                    medicines[i].eveningHour, medicines[i].eveningMinute);
    } else if(schedule == 0) {
      // No schedule set, use defaults
      if(i == 0) { medicines[i].morningHour = 8; medicines[i].morningMinute = 0; medicines[i].eveningHour = 20; medicines[i].eveningMinute = 0; }
      if(i == 1) { medicines[i].morningHour = 9; medicines[i].morningMinute = 0; medicines[i].eveningHour = 21; medicines[i].eveningMinute = 0; }
      if(i == 2) { medicines[i].morningHour = 10; medicines[i].morningMinute = 0; medicines[i].eveningHour = 22; medicines[i].eveningMinute = 0; }
      if(i == 3) { medicines[i].morningHour = 11; medicines[i].morningMinute = 0; medicines[i].eveningHour = 23; medicines[i].eveningMinute = 0; }
      medicines[i].scheduleLoaded = true;
      Serial.printf("   ⚠️ %s: Using default %02d:%02d / %02d:%02d\n",
                    medicines[i].name.c_str(),
                    medicines[i].morningHour, medicines[i].morningMinute,
                    medicines[i].eveningHour, medicines[i].eveningMinute);
    }
  }
  
  if(scheduleChanged) {
    Serial.println("  ⚡ Schedule updated! New times:");
    printSchedule();
  }
  Serial.println();
}

// ==================== WIFI CONNECTION ====================
void connectToWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.begin(ssid, password);
  
  int attempts = 0;
  while(WiFi.status() != WL_CONNECTED && attempts < 40) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  
  if(WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✓ WiFi Connected!");
    Serial.print("  IP: "); Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n✗ WiFi Failed!");
  }
}

// ==================== UTILITY FUNCTIONS ====================
void printSchedule() {
  Serial.println("\n╔══════════════════════════════════════════╗");
  Serial.println("║          CURRENT MEDICINE SCHEDULE       ║");
  Serial.println("╠═════╤════════════════╤══════════╤══════════╣");
  Serial.println("║ Box │ Medicine Name  │ Morning  │ Evening  ║");
  Serial.println("╠═════╪════════════════╪══════════╪══════════╣");
  
  for(int i = 0; i < 4; i++) {
    Serial.printf("║  %d  │ %-14s │ %02d:%02d    │ %02d:%02d    ║\n",
                  i+1, medicines[i].name.c_str(),
                  medicines[i].morningHour, medicines[i].morningMinute,
                  medicines[i].eveningHour, medicines[i].eveningMinute);
  }
  Serial.println("╚═════╧════════════════╧══════════╧══════════╝\n");
}
