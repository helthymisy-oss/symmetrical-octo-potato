let temperatureGauge, humidityGauge;
let temperatureTrendChart, humidityTrendChart;
let latestData = {};
const temperatureHistory = [];
const humidityHistory = [];
const temperatureLabels = [];
const humidityLabels = [];
const MAX_TEMPERATURE_POINTS = 20;

document.addEventListener('DOMContentLoaded', function () {
    initializeGauges();
    initializeTemperatureTrendChart();
    initializeHumidityTrendChart();
    startDataListening();
    updateTimestamp();
    setInterval(updateTimestamp, 3000);
    createFloatingParticles(); 

    // Settings listeners
    const saveBtn = document.getElementById('saveSettings');
    if (saveBtn) {
        saveBtn.addEventListener('click', saveTimerSettings);
    }
});

function initializeGauges() {
    temperatureGauge = createGauge('temperatureGauge', 0, 50, '°C', '#e74c3c');
    humidityGauge = createGauge('humidityGauge', 0, 100, '%', '#3498db');
}

function createGauge(canvasId, min, max, unit, color) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    if (!ctx) return;
    return new Chart(ctx, {
        type: 'doughnut',
        data: { datasets: [{ data: [0, max], backgroundColor: [color, '#ecf0f1'], borderWidth: 0, cutout: '70%' }] },
        options: { responsive: true, maintainAspectRatio: true, rotation: -90, circumference: 180, plugins: { legend: { display: false }, tooltip: { enabled: false } } }
    });
}

function updateGauge(gauge, value, max, elementId, unit) {
    if (!gauge) return;
    if (value === undefined || value === null || isNaN(value)) {
        value = 0; 
    }
    gauge.data.datasets[0].data = [value, max - value];
    gauge.update('none');
    const el = document.getElementById(elementId);
    if (el) el.textContent = `${parseFloat(value).toFixed(1)}${unit}`;
}

function startDataListening() {
    fetchSensorData();
    setInterval(fetchSensorData, 3000);
}

async function fetchSensorData() {
    try {
        const response = await fetch('/sensor_data');
        if (!response.ok) {
            throw new Error(`Failed to load sensor data: ${response.status}`);
        }
        const data = await response.json();
        latestData = data;
        updateSensorData(data);
        updateControlUI(data);
    } catch (error) {
        console.error('Local sensor fetch error:', error);
    }
}

function updateSensorData(data) {
    // 1. Environment
    if (data.temperature !== undefined) {
        updateGauge(temperatureGauge, data.temperature, 50, 'tempValue', '°C');
        appendTemperatureHistory(data.temperature);
        const tempStatus = document.getElementById('tempStatus');
        if (tempStatus) {
            if (data.temperature < 18) {
                tempStatus.textContent = "Too Low";
                tempStatus.className = 'gauge-status critical';
            } else if (data.temperature > 28) {
                tempStatus.textContent = "Too High";
                tempStatus.className = 'gauge-status warning';
            } else {
                tempStatus.textContent = "Optimal";
                tempStatus.className = 'gauge-status optimal';
            }
        }
    }

    if (data.humidity !== undefined) {
        updateGauge(humidityGauge, data.humidity, 100, 'humValue', '%');
        appendHumidityHistory(data.humidity);
        const humStatus = document.getElementById('humStatus');
        if (humStatus) {
            if (data.humidity < 40) {
                humStatus.textContent = "Dry";
                humStatus.className = 'gauge-status warning';
            } else if (data.humidity > 80) {
                humStatus.textContent = "Humid";
                humStatus.className = 'gauge-status warning';
            } else {
                humStatus.textContent = "Normal";
                humStatus.className = 'gauge-status optimal';
            }
        }
    }

    // 2. Pumps Status
    updatePumpStatusUI('pump1', data.pump1);
    updatePumpStatusUI('pump2', data.pump2);

    // 3. Water Levels
    // Layer 1 (Ultrasonic): 20cm height. Calculation: (20 - Distance) / 20 * 100
    if (data.dist1 !== undefined) {
        const height1 = 20;
        const level1 = Math.max(0, Math.min(100, ((height1 - data.dist1) / height1) * 100));
        updateWaterLevelUI(1, level1);
    }
    
    // Layer 2 (Analog Sensor): Nano already sends percentage directly.
    if (data.dist2 !== undefined) {
        const level2 = Math.max(0, Math.min(100, data.dist2));
        updateWaterLevelUI(2, level2);
    }
}

function updatePumpStatusUI(id, state) {
    const card = document.getElementById(`${id}Card`);
    const statusEl = document.getElementById(`${id}Status`);
    if (!card || !statusEl) return;

    if (state === 'ON' || state === 1 || state === true) {
        card.classList.add('active');
        statusEl.textContent = 'ON';
    } else {
        card.classList.remove('active');
        statusEl.textContent = 'OFF';
    }
}

function updateWaterLevelUI(index, level) {
    const waterFill = document.getElementById(`waterFill${index}`);
    const waterPercentage = document.getElementById(`waterPercentage${index}`);
    if (waterFill) waterFill.style.height = `${parseFloat(level).toFixed(0)}%`;
    if (waterPercentage) waterPercentage.textContent = `${parseFloat(level).toFixed(0)}%`;
}

// --- Control Logic ---

function updateControlUI(data) {
    // Only update inputs if they are not being edited (focus)
    const offInput = document.getElementById('offTime');
    const onInput = document.getElementById('onTime');
    
    if (offInput && document.activeElement !== offInput) offInput.value = data.off_time;
    if (onInput && document.activeElement !== onInput) onInput.value = data.on_time;

    // Update Manual Button States
    updateManualButtonUI('pump1', data.manual_pump1);
    updateManualButtonUI('pump2', data.manual_pump2);
}

function updateManualButtonUI(pumpKey, mode) {
    const modes = ['ON', 'OFF', 'AUTO'];
    modes.forEach(m => {
        const btn = document.getElementById(`${pumpKey}_${m.toLowerCase()}`);
        if (btn) {
            if (mode === m) btn.classList.add('active');
            else btn.classList.remove('active');
        }
    });
}

async function setManual(pumpKey, mode) {
    const payload = {};
    payload[`manual_${pumpKey}`] = mode;
    try {
        const response = await fetch('/sensor_data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (response.ok) {
            console.log(`Manual mode for ${pumpKey} set to ${mode}`);
            // Optimistic UI update
            updateManualButtonUI(pumpKey, mode);
        }
    } catch (err) {
        console.error('Error setting manual mode:', err);
    }
}

async function saveTimerSettings() {
    const offTime = parseInt(document.getElementById('offTime').value);
    const onTime = parseInt(document.getElementById('onTime').value);
    
    if (isNaN(offTime) || isNaN(onTime)) return alert("Please enter valid numbers");

    try {
        const response = await fetch('/sensor_data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ off_time: offTime, on_time: onTime })
        });
        if (response.ok) {
            const btn = document.getElementById('saveSettings');
            btn.textContent = "Saved!";
            btn.classList.add('active');
            setTimeout(() => {
                btn.textContent = "Save Settings";
                btn.classList.remove('active');
            }, 2000);
        }
    } catch (err) {
        console.error('Error saving settings:', err);
    }
}

// --- Charting & Aesthetics ---

function initializeTemperatureTrendChart() {
    const ctx = document.getElementById('temperatureTrendChart').getContext('2d');
    if (!ctx) return;
    temperatureTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: temperatureLabels,
            datasets: [{
                label: 'Temperature (°C)',
                data: temperatureHistory,
                borderColor: '#e74c3c',
                backgroundColor: 'rgba(231, 76, 60, 0.2)',
                fill: true,
                tension: 0.25,
                pointRadius: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { display: true, title: { display: true, text: 'Time' } },
                y: { display: true, title: { display: true, text: '°C' }, suggestedMin: 10, suggestedMax: 35 }
            },
            plugins: { legend: { display: true } }
        }
    });
}

function appendTemperatureHistory(value) {
    if (temperatureHistory.length >= MAX_TEMPERATURE_POINTS) {
        temperatureHistory.shift();
        temperatureLabels.shift();
    }
    temperatureHistory.push(value);
    temperatureLabels.push(new Date().toLocaleTimeString());
    if (temperatureTrendChart) {
        temperatureTrendChart.update('none');
    }
}

function initializeHumidityTrendChart() {
    const ctx = document.getElementById('humidityTrendChart').getContext('2d');
    if (!ctx) return;
    humidityTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: humidityLabels,
            datasets: [{
                label: 'Humidity (%)',
                data: humidityHistory,
                borderColor: '#3498db',
                backgroundColor: 'rgba(52, 152, 219, 0.2)',
                fill: true,
                tension: 0.25,
                pointRadius: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { display: true, title: { display: true, text: 'Time' } },
                y: { display: true, title: { display: true, text: '%' }, suggestedMin: 0, suggestedMax: 100 }
            },
            plugins: { legend: { display: true } }
        }
    });
}

function appendHumidityHistory(value) {
    if (humidityHistory.length >= MAX_TEMPERATURE_POINTS) {
        humidityHistory.shift();
        humidityLabels.shift();
    }
    humidityHistory.push(value);
    humidityLabels.push(new Date().toLocaleTimeString());
    if (humidityTrendChart) {
        humidityTrendChart.update('none');
    }
}

function createFloatingParticles() {
    const container = document.querySelector('.floating-particles');
    if (!container) return;
    for (let i = 0; i < 20; i++) {
        const particle = document.createElement('div');
        particle.style.cssText = `position: absolute; width: ${Math.random()*3+1}px; height: ${Math.random()*3+1}px; background: rgba(34, 197, 94, ${Math.random()*0.5+0.2}); border-radius: 50%; left: ${Math.random()*100}%; animation: float ${Math.random()*20+15}s infinite linear; animation-delay: ${Math.random()*-20}s;`;
        container.appendChild(particle);
    }
}

function updateTimestamp() {
    const lastUpdateEl = document.getElementById('lastUpdate');
    if (lastUpdateEl) {
        lastUpdateEl.textContent = `Last Updated: ${new Date().toLocaleString()}`;
    }
}
