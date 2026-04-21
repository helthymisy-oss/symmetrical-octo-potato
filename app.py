import os
import random
import sys
from dotenv import load_dotenv
from flask import Flask, render_template, request, jsonify
from flask_cors import CORS

load_dotenv()
app = Flask(__name__)
CORS(app)

local_sensor_state = {
    "temperature": 24.5,
    "humidity": 65.0,
    "dist1": 12.0,
    "dist2": 15.0,
    "pump1": "OFF",
    "pump2": "OFF",
    "off_time": 30,      # minutes
    "on_time": 5,        # minutes
    "manual_pump1": "AUTO", # AUTO, ON, OFF
    "manual_pump2": "AUTO"
}

def randomize_value(value, delta, minimum, maximum):
    value += random.uniform(-delta, delta)
    return round(max(minimum, min(maximum, value)), 1)

@app.route("/sensor_data", methods=["GET", "POST"])
def sensor_data():
    if request.method == "POST":
        data = request.get_json(silent=True)
        if not data:
            return jsonify({"error": "Invalid JSON payload"}), 400

        for key, value in data.items():
            if key in local_sensor_state:
                local_sensor_state[key] = value

        return jsonify({"status": "updated", "data": local_sensor_state})

    return jsonify(local_sensor_state)

@app.route("/")
def dashboard():
    return render_template("dashboard.html")

if __name__ == "__main__":
    # app.run(debug=True)
    app.run(host='0.0.0.0', port=5000)
