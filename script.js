// View Management Logic
function showView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const targetView = document.getElementById(viewId);
    if (targetView) {
        targetView.classList.add('active');
        // Smooth scroll to top when changing views
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    lucide.createIcons();
}

function showSubView(subViewId) {
    document.querySelectorAll('.sub-view').forEach(v => v.classList.remove('active'));
    document.getElementById(subViewId).classList.add('active');
    
    // Update sidebar active state
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.getAttribute('data-view') === subViewId) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
    lucide.createIcons();
    if (subViewId === 'history-view' && isAuthenticated) {
        loadPredictions().catch(error => alert(`History could not be loaded: ${error.message}`));
    }
    if (subViewId === 'analytics-view' && isAuthenticated) {
        loadStats().catch(error => alert(`Analytics could not be loaded: ${error.message}`));
    }
}

const foodImages = {
    tomato: { name: 'Tomato', image: '/static/images/tomato-salad.jpg' },
    apple: { name: 'Apple', image: '/static/images/apple.jpg' },
    broccoli: { name: 'Broccoli', image: '/static/images/broccoli.jpg' },
    carrot: { name: 'Carrot', image: '/static/images/carrot.jpg' },
    banana: { name: 'Banana', image: '/static/images/banana.jpg' },
    orange: { name: 'Orange', image: '/static/images/orange.jpg' },
    cucumber: { name: 'Cucumber', image: '/static/images/cucumber.jpg' },
    milk: { name: 'Milk', image: '/static/images/milk.jpg' },
    bread: { name: 'Bread', image: '/static/images/bread.jpg' }
};
let isAuthenticated = false;
let latestPrediction = null;
let predictionRecords = [];

async function requestJson(url, options) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `The request failed (${response.status}).`);
    return data;
}

function predictionImage(record) {
    const keyFromName = Object.keys(foodImages).find(key =>
        foodImages[key].name.toLowerCase() === String(record.food_type || '').trim().toLowerCase()
    );
    const food = foodImages[keyFromName || record.food_key];
    return food ? food.image : (record.food_image || '/static/images/fresh-vegetables.jpg');
}

function formatPredictionDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

function updateFoodPreview() {
    const select = document.getElementById('foodType');
    const food = select && foodImages[select.value];
    if (!food) return;
    const preview = document.querySelector('.preview-img img');
    const label = document.getElementById('food-preview-label');
    if (preview) {
        preview.src = food.image;
        preview.alt = food.name;
    }
    if (label) label.textContent = food.name;
}

function renderRecentPrediction(record) {
    const container = document.getElementById('recent-prediction-list');
    const footer = document.getElementById('recent-prediction-footer');
    if (!container || !footer) return;
    container.replaceChildren();
    if (!record) {
        const empty = document.createElement('p');
        empty.className = 'recent-empty';
        empty.textContent = 'Your latest food check will appear here.';
        container.appendChild(empty);
        footer.querySelector('span').textContent = 'Run a prediction to see your latest result.';
        return;
    }

    const item = document.createElement('div');
    item.className = 'prediction-item';
    const image = document.createElement('img');
    image.src = predictionImage(record);
    image.alt = record.food_type;
    const info = document.createElement('div');
    info.className = 'item-info';
    const name = document.createElement('h4');
    name.textContent = record.food_type;
    const date = document.createElement('p');
    date.textContent = formatPredictionDate(record.timestamp);
    const status = document.createElement('span');
    status.className = `status-tag ${record.status.toLowerCase().replaceAll(' ', '-')}`;
    status.textContent = record.status;
    info.append(name, date, status);
    item.append(image, info);
    container.appendChild(item);
    footer.querySelector('span').textContent = `${record.risk_score}% spoilage risk • ${record.shelf_life} remaining`;
}

function renderHistory(records) {
    const tbody = document.getElementById('history-rows');
    const count = document.getElementById('history-count');
    if (!tbody || !count) return;
    predictionRecords = records;
    const searchTerm = document.getElementById('history-search').value.trim().toLowerCase();
    const selectedDate = document.getElementById('history-date').value;
    const selectedStatus = document.getElementById('history-status').value;
    const filteredRecords = predictionRecords.filter(record => {
        const matchesFood = !searchTerm || record.food_type.toLowerCase().includes(searchTerm);
        const recordDate = new Date(record.timestamp);
        const localDate = Number.isNaN(recordDate.getTime()) ? '' :
            `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, '0')}-${String(recordDate.getDate()).padStart(2, '0')}`;
        const matchesDate = !selectedDate || localDate === selectedDate;
        const matchesStatus = selectedStatus === 'all' || record.status === selectedStatus;
        return matchesFood && matchesDate && matchesStatus;
    });
    tbody.replaceChildren();
    const filtersActive = Boolean(searchTerm || selectedDate || selectedStatus !== 'all');
    count.textContent = filtersActive
        ? `${filteredRecords.length} of ${records.length} records`
        : `${records.length} ${records.length === 1 ? 'record' : 'records'}`;
    if (!filteredRecords.length) {
        const row = tbody.insertRow();
        row.className = 'history-empty';
        const cell = row.insertCell();
        cell.colSpan = 5;
        cell.textContent = records.length ? 'No predictions match these filters.' : 'No prediction history yet.';
        return;
    }

    filteredRecords.forEach(record => {
        const row = tbody.insertRow();
        row.dataset.predictionId = record.id;
        const foodCell = row.insertCell();
        const food = document.createElement('div');
        food.className = 'history-food';
        const image = document.createElement('img');
        image.src = predictionImage(record);
        image.alt = record.food_type;
        const name = document.createElement('strong');
        name.textContent = record.food_type;
        food.append(image, name);
        foodCell.appendChild(food);

        row.insertCell().textContent = formatPredictionDate(record.timestamp);
        row.insertCell().textContent = record.shelf_life;
        const statusCell = row.insertCell();
        const status = document.createElement('span');
        status.className = `status-tag ${record.status.toLowerCase().replaceAll(' ', '-')}`;
        status.textContent = record.status;
        statusCell.appendChild(status);

        const actionCell = row.insertCell();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'history-delete-btn';
        button.dataset.deleteHistory = '';
        button.setAttribute('aria-label', `Delete ${record.food_type} prediction`);
        button.title = 'Delete record';
        const icon = document.createElement('i');
        icon.dataset.lucide = 'trash-2';
        button.appendChild(icon);
        actionCell.appendChild(button);
    });
    lucide.createIcons();
}

function renderRiskBreakdown(prediction) {
    const intro = document.getElementById('risk-breakdown-intro');
    const list = document.getElementById('risk-breakdown-list');
    const breakdown = prediction.risk_breakdown || {};
    const storageLabel = prediction.storage_condition === 'refrigerated' ? 'refrigerated' : 'room-temperature';
    const items = [
        `Food profile (${prediction.food_type}): about ${breakdown.expected_shelf_life_days} days for ${storageLabel} storage.`,
        `Stored for ${prediction.storage_days} days: +${breakdown.storage_points} risk points.`,
        `Temperature (${prediction.temperature} °C): +${breakdown.temperature_points} risk points.`,
        `Humidity (${prediction.humidity}%): +${breakdown.humidity_points} risk points.`,
        `Starting freshness (${prediction.initial_freshness}): +${breakdown.freshness_points} risk points.`,
        `Base estimate: ${breakdown.base_points} points.`
    ];
    intro.textContent = 'The demo score combines these food and storage factors:';
    list.replaceChildren();
    items.forEach(text => {
        const item = document.createElement('li');
        item.textContent = text;
        list.appendChild(item);
    });
}

async function loadPredictions() {
    const records = await requestJson('/api/predictions');
    renderHistory(records);
    renderRecentPrediction(records[0] || null);
}

async function loadNotifications() {
    const content = document.getElementById('notificationContent');
    content.textContent = 'Loading recent activity...';
    try {
        const records = await requestJson('/api/predictions');
        content.replaceChildren();
        if (!records.length) {
            const empty = document.createElement('p');
            empty.textContent = 'No food checks yet. Your recent predictions will appear here.';
            content.appendChild(empty);
            return;
        }

        records.slice(0, 3).forEach(record => {
            const item = document.createElement('article');
            item.className = 'notification-item';
            const image = document.createElement('img');
            image.src = predictionImage(record);
            image.alt = '';
            const details = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = `${record.food_type} • ${record.status}`;
            const summary = document.createElement('p');
            summary.textContent = `${record.risk_score}% estimated risk • ${formatPredictionDate(record.timestamp)}`;
            details.append(title, summary);
            item.append(image, details);
            content.appendChild(item);
        });
    } catch (error) {
        content.textContent = `Could not load notifications: ${error.message}`;
    }
}

async function loadStats() {
    const stats = await requestJson('/api/stats');
    document.querySelectorAll('[data-stat]').forEach(element => {
        element.textContent = stats[element.dataset.stat] ?? 0;
    });
    const total = document.getElementById('dashboard-total');
    if (total) total.textContent = stats.total;

    const categoryNames = { vegetables: 'Vegetables', fruits: 'Fruits', dairy: 'Dairy', bakery: 'Bakery' };
    const categoryColors = { vegetables: '#22C55E', fruits: '#F97316', dairy: '#38BDF8', bakery: '#C084FC' };
    const chart = document.querySelector('#dashboard-section .donut-placeholder');
    if (chart) {
        let current = 0;
        const segments = Object.keys(categoryNames).map(category => {
            const count = (stats.categories && stats.categories[category]) || 0;
            const start = current;
            current += stats.total ? count / stats.total * 100 : 0;
            return `${categoryColors[category]} ${start}% ${current}%`;
        });
        chart.style.background = stats.total ? `conic-gradient(${segments.join(', ')})` : '#E2E8F0';
        chart.style.borderColor = 'transparent';
    }
    const analyticsChart = document.getElementById('analytics-category-donut');
    const analyticsTotal = document.getElementById('analytics-category-total');
    if (analyticsChart) {
        let current = 0;
        const segments = Object.keys(categoryNames).map(category => {
            const count = (stats.categories && stats.categories[category]) || 0;
            const start = current;
            current += stats.total ? count / stats.total * 100 : 0;
            return `${categoryColors[category]} ${start}% ${current}%`;
        });
        analyticsChart.style.background = stats.total ? `conic-gradient(${segments.join(', ')})` : '#243247';
    }
    if (analyticsTotal) analyticsTotal.textContent = stats.total;
    document.querySelectorAll('.chart-legend [data-category]').forEach(item => {
        const categoryCount = (stats.categories && stats.categories[item.dataset.category]) || 0;
        const percentage = stats.total ? Math.round(categoryCount / stats.total * 100) : 0;
        item.lastChild.textContent = ` ${percentage}%`;
        item.setAttribute('aria-label', `${categoryNames[item.dataset.category]} ${percentage}% (${categoryCount} predictions)`);
    });
    Object.keys(categoryNames).forEach(category => {
        const categoryCount = (stats.categories && stats.categories[category]) || 0;
        const percentage = stats.total ? Math.round(categoryCount / stats.total * 100) : 0;
        const value = document.querySelector(`[data-category-percentage="${category}"]`);
        const bar = document.querySelector(`[data-category-bar="${category}"]`);
        if (value) value.textContent = `${percentage}%`;
        if (bar) bar.style.width = `${percentage}%`;
    });
    const freshnessPercent = document.getElementById('analytics-freshness-percent');
    const freshnessCount = document.getElementById('analytics-freshness-count');
    if (freshnessPercent) freshnessPercent.textContent = `${stats.total ? Math.round(stats.fresh / stats.total * 100) : 0}%`;
    if (freshnessCount) freshnessCount.textContent = `${stats.fresh} of ${stats.total} checks`;
}

async function refreshDashboard() {
    await Promise.all([loadPredictions(), loadStats()]);
}

// Auth Mode Switching (Login <-> Register)
function toggleAuthMode(mode) {
    const loginCard = document.getElementById('loginFormCard');
    const registerCard = document.getElementById('registerFormCard');
    
    if (mode === 'register') {
        loginCard.style.display = 'none';
        registerCard.style.display = 'block';
    } else {
        loginCard.style.display = 'block';
        registerCard.style.display = 'none';
    }
    lucide.createIcons();
}

// Particle background effect
function createParticles() {
    const container = document.getElementById('particles');
    if (!container) return;
    const particleCount = 40; // Increased for better effect

    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        
        const size = Math.random() * 8 + 2 + 'px';
        particle.style.width = size;
        particle.style.height = size;
        particle.style.left = Math.random() * 100 + '%';
        particle.style.top = Math.random() * 100 + '%';
        particle.style.background = 'radial-gradient(circle, rgba(255,255,255,0.8), transparent)';
        particle.style.position = 'absolute';
        particle.style.borderRadius = '50%';
        particle.style.pointerEvents = 'none';
        
        const duration = Math.random() * 15 + 10;
        const delay = Math.random() * 10;
        
        particle.animate([
            { transform: 'translateY(0) translateX(0) scale(1)', opacity: 0 },
            { transform: `translateY(-100px) translateX(${Math.random() * 50 - 25}px) scale(1.5)`, opacity: 0.6, offset: 0.5 },
            { transform: `translateY(-200px) translateX(${Math.random() * 100 - 50}px) scale(0)`, opacity: 0 }
        ], {
            duration: duration * 1000,
            iterations: Infinity,
            delay: delay * 1000,
            easing: 'ease-in-out'
        });

        container.appendChild(particle);
    }
}

// Parallax effect on branding side
function initParallax() {
    const branding = document.querySelector('.branding-side');
    const content = document.querySelector('.branding-content');
    if (!branding || !content) return;
    
    branding.addEventListener('mousemove', (e) => {
        const { clientX, clientY } = e;
        const { width, height } = branding.getBoundingClientRect();
        
        const moveX = (clientX / width - 0.5) * 20;
        const moveY = (clientY / height - 0.5) * 20;
        
        content.style.transform = `translateX(${moveX}px) translateY(${moveY}px)`;
    });
    
    branding.addEventListener('mouseleave', () => {
        content.style.transform = 'translateX(0) translateY(0)';
        content.style.transition = 'transform 0.5s ease';
    });
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    createParticles();
    initParallax();
    lucide.createIcons();

    // Mouse tracking for auth card glow
    const authCards = document.querySelectorAll('.form-card');
    authCards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            card.style.setProperty('--mouse-x', `${x}%`);
            card.style.setProperty('--mouse-y', `${y}%`);
        });
    });

    // Login Form Submission
    const loginForm = document.getElementById('loginFormActual');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = loginForm.querySelector('input[type="email"]').value;
            const password = loginForm.querySelector('input[type="password"]').value;

            try {
                const response = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });

                const data = await response.json();
                if (response.ok) {
                    isAuthenticated = true;
                    document.querySelector('.profile-info span').textContent = data.user.name;
                    document.getElementById('dashboard-user-name').textContent = data.user.name;
                    document.getElementById('profile-name').textContent = data.user.name;
                    document.getElementById('profile-email').textContent = data.user.email;
                    showView('dashboard-section');
                    try {
                        await refreshDashboard();
                    } catch (error) {
                        alert(`Signed in, but dashboard data could not be loaded: ${error.message}`);
                    }
                } else {
                    alert(data.error || 'Login failed');
                }
            } catch (error) {
                console.error('Error:', error);
                alert('An error occurred during login');
            }
        });
    }

    // Register Form Submission
    const registerForm = document.getElementById('registerFormActual');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const full_name = document.getElementById('regFullName').value;
            const email = document.getElementById('regEmail').value;
            const password = document.getElementById('regPassword').value;

            try {
                const response = await fetch('/api/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ full_name, email, password })
                });

                const data = await response.json();
                if (response.ok) {
                    alert('Registration successful! Please login.');
                    toggleAuthMode('login');
                } else {
                    alert(data.error || 'Registration failed');
                }
            } catch (error) {
                console.error('Error:', error);
                alert('An error occurred during registration');
            }
        });
    }

    // Sidebar Navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const viewId = item.getAttribute('data-view');
            if (viewId) showSubView(viewId);
        });
    });

    const historyTable = document.querySelector('.history-table');
    if (historyTable) {
        historyTable.addEventListener('click', async (e) => {
            const deleteButton = e.target.closest('[data-delete-history]');
            if (!deleteButton) return;
            const row = deleteButton.closest('tr');
            const predictionId = row && row.dataset.predictionId;
            if (!predictionId) return;
            deleteButton.disabled = true;
            try {
                await requestJson(`/api/predictions/${encodeURIComponent(predictionId)}`, { method: 'DELETE' });
                await refreshDashboard();
            } catch (error) {
                alert(error.message);
                deleteButton.disabled = false;
            }
        });
    }

    const historySearch = document.getElementById('history-search');
    const historyDate = document.getElementById('history-date');
    const historyStatus = document.getElementById('history-status');
    const clearHistoryFilters = document.getElementById('history-filter-clear');
    [historySearch, historyDate, historyStatus].forEach(filter => {
        filter.addEventListener('input', () => renderHistory(predictionRecords));
        filter.addEventListener('change', () => renderHistory(predictionRecords));
    });
    clearHistoryFilters.addEventListener('click', () => {
        historySearch.value = '';
        historyDate.value = '';
        historyStatus.value = 'all';
        renderHistory(predictionRecords);
        historySearch.focus();
    });

    const viewAllPredictions = document.getElementById('view-all-predictions');
    if (viewAllPredictions) {
        viewAllPredictions.addEventListener('click', (e) => {
            e.preventDefault();
            showSubView('history-view');
        });
    }

    const notificationToggle = document.getElementById('notificationToggle');
    const notificationPanel = document.getElementById('notificationPanel');
    const notificationWrapper = document.querySelector('.notification-wrapper');
    if (notificationToggle && notificationPanel && notificationWrapper) {
        notificationToggle.addEventListener('click', async () => {
            const isOpening = notificationPanel.hidden;
            notificationPanel.hidden = !isOpening;
            notificationToggle.setAttribute('aria-expanded', String(isOpening));
            if (isOpening) await loadNotifications();
        });
        document.addEventListener('click', event => {
            if (!notificationWrapper.contains(event.target)) {
                notificationPanel.hidden = true;
                notificationToggle.setAttribute('aria-expanded', 'false');
            }
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !notificationPanel.hidden) {
                notificationPanel.hidden = true;
                notificationToggle.setAttribute('aria-expanded', 'false');
                notificationToggle.focus();
            }
        });
    }

    const foodTypeSelect = document.getElementById('foodType');
    if (foodTypeSelect) {
        foodTypeSelect.addEventListener('change', updateFoodPreview);
        updateFoodPreview();
    }

    // Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await requestJson('/logout');
                isAuthenticated = false;
                showView('auth-section');
            } catch (error) {
                alert(`Logout failed: ${error.message}`);
            }
        });
    }

    // Prediction Form Submission
    const predictionForm = document.getElementById('predictionForm');
    if (predictionForm) {
        predictionForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitButton = predictionForm.querySelector('button[type="submit"]');
            const originalContent = Array.from(submitButton.childNodes, node => node.cloneNode(true));
            submitButton.disabled = true;
            submitButton.textContent = 'Predicting...';
            const formData = {
                food_type: document.getElementById('foodType').value,
                temperature: Number(document.getElementById('temperature').value),
                humidity: Number(document.getElementById('humidity').value),
                storage_days: Number(document.getElementById('storageDays').value),
                packaging_type: document.getElementById('packagingType').value,
                storage_condition: document.getElementById('storageCondition').value,
                initial_freshness: document.getElementById('initialFreshness').value
            };

            try {
                const data = await requestJson('/api/predict', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formData)
                });

                latestPrediction = data;
                document.getElementById('resultRiskScore').textContent = `${data.risk_score}%`;
                document.getElementById('resultShelfLife').textContent = data.shelf_life;
                document.getElementById('resultStatus').textContent = data.status;
                document.getElementById('resultRecommendation').textContent = data.recommendation;
                renderRiskBreakdown(data);
                const meterFill = document.getElementById('risk-meter-fill');
                meterFill.style.strokeDashoffset = String(125.6 * (1 - data.risk_score / 100));
                const resultImage = document.getElementById('resultFoodImage');
                resultImage.src = predictionImage(data);
                resultImage.alt = data.food_type;
                showSubView('result-view');
                refreshDashboard().catch(error => {
                    alert(`Prediction was saved, but dashboard data could not refresh: ${error.message}`);
                });
            } catch (error) {
                console.error('Error:', error);
                alert(`Prediction failed: ${error.message || 'Please check your connection and try again.'}`);
            } finally {
                submitButton.disabled = false;
                submitButton.replaceChildren(...originalContent);
                lucide.createIcons();
            }
        });
    }

    const downloadReportButton = document.getElementById('downloadReportBtn');
    if (downloadReportButton) {
        downloadReportButton.addEventListener('click', () => {
            if (!latestPrediction) {
                alert('Run a prediction before downloading its report.');
                return;
            }
            const report = [
                'FoodFresh AI - Prediction Report',
                `Food: ${latestPrediction.food_type}`,
                `Temperature: ${latestPrediction.temperature} °C`,
                `Humidity: ${latestPrediction.humidity}%`,
                `Storage duration: ${latestPrediction.storage_days} days`,
                `Storage condition: ${latestPrediction.storage_condition}`,
                `Packaging: ${latestPrediction.packaging_type}`,
                `Initial freshness: ${latestPrediction.initial_freshness}`,
                `Spoilage risk estimate: ${latestPrediction.risk_score}%`,
                `Status: ${latestPrediction.status}`,
                `Estimated remaining shelf life: ${latestPrediction.shelf_life}`,
                `Recommendation: ${latestPrediction.recommendation}`,
                `Checked: ${formatPredictionDate(latestPrediction.timestamp)}`,
                '',
                'Note: This is a rule-based estimate for demonstration, not a food-safety test.'
            ].join('\r\n');
            const reportBlob = new Blob([report], { type: 'text/plain;charset=utf-8' });
            const downloadUrl = URL.createObjectURL(reportBlob);
            const link = document.createElement('a');
            const fileFoodName = latestPrediction.food_type.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            link.href = downloadUrl;
            link.download = `foodfresh-${fileFoodName}-report.txt`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        });
    }
});
