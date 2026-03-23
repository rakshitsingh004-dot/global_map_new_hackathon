# app.py
from flask import Flask, jsonify
from flask_socketio import SocketIO
from flask_cors import CORS
from apscheduler.schedulers.background import BackgroundScheduler
import requests
import db
import time
import os

app = Flask(__name__)
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*")

# Database setup
db.init_db()

def fetch_disease_data():
    print("Fetching data from disease.sh...", flush=True)
    try:
        response = requests.get('https://disease.sh/v3/covid-19/countries', timeout=10)
        if response.status_code == 200:
            data = response.json()
            hotspots = []
            for item in data:
                cases = item.get('cases', 0)
                if cases <= 0:
                    continue
                # Determine severity
                severity = 'low'
                active = item.get('active', 0)
                if active > 500000:
                    severity = 'critical'
                elif active > 100000:
                    severity = 'high'
                elif active > 10000:
                    severity = 'moderate'

                # 1. COVID-19 base data
                hotspots.append({
                    'country': item.get('country'),
                    'disease': 'COVID-19',
                    'lat': item['countryInfo']['lat'],
                    'lng': item['countryInfo']['long'],
                    'cases': cases,
                    'deaths': item.get('deaths', 0),
                    'recovered': item.get('recovered', 0),
                    'active': active,
                    'updated': item.get('updated', int(time.time() * 1000)),
                    'severity': severity
                })

                # 2. Common Cold (Mocked proportionately)
                cold_cases = int(cases * 5.5)
                cold_active = int(active * 12.0)
                cold_deaths = int(item.get('deaths', 0) * 0.001)
                cold_severity = 'high' if cold_active > 2000000 else ('moderate' if cold_active > 100000 else 'low')
                hotspots.append({
                    'country': item.get('country'),
                    'disease': 'Common Cold',
                    'lat': item['countryInfo']['lat'],
                    'lng': item['countryInfo']['long'],
                    'cases': cold_cases,
                    'deaths': cold_deaths,
                    'recovered': int(cold_cases * 0.95),
                    'active': cold_active,
                    'updated': int(time.time() * 1000),
                    'severity': cold_severity
                })

                # 3. Fever / Influenza (Mocked proportionately)
                fever_cases = int(cases * 2.1)
                fever_active = int(active * 4.5)
                fever_deaths = int(item.get('deaths', 0) * 0.05)
                fever_severity = 'critical' if fever_active > 1500000 else ('high' if fever_active > 300000 else 'moderate')
                hotspots.append({
                    'country': item.get('country'),
                    'disease': 'Fever/Flu',
                    'lat': item['countryInfo']['lat'],
                    'lng': item['countryInfo']['long'],
                    'cases': fever_cases,
                    'deaths': fever_deaths,
                    'recovered': int(fever_cases * 0.88),
                    'active': fever_active,
                    'updated': int(time.time() * 1000),
                    'severity': fever_severity
                })
            
            # Save to DB
            db.save_hotspots(hotspots)
            print(f"Saved {len(hotspots)} hotspots.", flush=True)
            
            # Broadcast to clients
            socketio.emit('hotspots_update', hotspots)
        else:
            print(f"Failed to fetch: {response.status_code}")
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"Error fetching data: {e}", flush=True)

# Schedule background task to run every 10 minutes
scheduler = BackgroundScheduler()
scheduler.add_job(func=fetch_disease_data, trigger="interval", minutes=10)
scheduler.start()

@app.route('/api/hotspots', methods=['GET'])
def get_hotspots():
    hotspots = db.get_hotspots()
    return jsonify(hotspots)

@socketio.on('connect')
def handle_connect():
    print('Client connected')
    # Send current data immediately on connect
    hotspots = db.get_hotspots()
    socketio.emit('hotspots_update', hotspots)

if __name__ == '__main__':
    # Initial fetch
    fetch_disease_data()
    print("Starting Flask server on port 5000...", flush=True)
    socketio.run(app, host='0.0.0.0', port=5001, allow_unsafe_werkzeug=True)
