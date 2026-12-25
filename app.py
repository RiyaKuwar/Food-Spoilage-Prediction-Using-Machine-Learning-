from flask import Flask, render_template, request, jsonify, session, url_for
from flask_pymongo import PyMongo
from bson import ObjectId
from werkzeug.security import generate_password_hash, check_password_hash
import datetime
import math
import os

app = Flask(__name__)
app.secret_key = os.urandom(24)

# MongoDB Configuration
# Replace 'your_mongodb_uri' with your actual MongoDB connection string
app.config["MONGO_URI"] = "mongodb://localhost:27017/food_spoilage_db"
mongo = PyMongo(app)

FOOD_PROFILES = {
    'tomato': {'name': 'Tomato', 'image': 'tomato-salad.jpg', 'category': 'vegetables', 'refrigerated_days': 7, 'room_days': 5, 'risk_sensitivity': 1.02},
    'apple': {'name': 'Apple', 'image': 'apple.jpg', 'category': 'fruits', 'refrigerated_days': 21, 'room_days': 7, 'risk_sensitivity': 0.75},
    'broccoli': {'name': 'Broccoli', 'image': 'broccoli.jpg', 'category': 'vegetables', 'refrigerated_days': 5, 'room_days': 2, 'risk_sensitivity': 1.2},
    'carrot': {'name': 'Carrot', 'image': 'carrot.jpg', 'category': 'vegetables', 'refrigerated_days': 14, 'room_days': 4, 'risk_sensitivity': 0.82},
    'banana': {'name': 'Banana', 'image': 'banana.jpg', 'category': 'fruits', 'refrigerated_days': 6, 'room_days': 4, 'risk_sensitivity': 1.12},
    'orange': {'name': 'Orange', 'image': 'orange.jpg', 'category': 'fruits', 'refrigerated_days': 14, 'room_days': 7, 'risk_sensitivity': 0.92},
    'cucumber': {'name': 'Cucumber', 'image': 'cucumber.jpg', 'category': 'vegetables', 'refrigerated_days': 7, 'room_days': 3, 'risk_sensitivity': 0.96},
    'milk': {'name': 'Milk', 'image': 'milk.jpg', 'category': 'dairy', 'refrigerated_days': 7, 'room_days': 1, 'risk_sensitivity': 1.25},
    'bread': {'name': 'Bread', 'image': 'bread.jpg', 'category': 'bakery', 'refrigerated_days': 7, 'room_days': 4, 'risk_sensitivity': 1.08},
}

# Routes
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    users = mongo.db.users
    
    existing_user = users.find_one({'email': data['email']})
    if existing_user:
        return jsonify({'error': 'User already exists'}), 400
    
    hashed_password = generate_password_hash(data['password'])
    users.insert_one({
        'full_name': data.get('full_name', 'User'),
        'email': data['email'],
        'password': hashed_password,
        'created_at': datetime.datetime.utcnow()
    })
    
    return jsonify({'message': 'Registration successful'}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    users = mongo.db.users
    user = users.find_one({'email': data['email']})
    
    if user and check_password_hash(user['password'], data['password']):
        session['user_id'] = str(user['_id'])
        session['user_name'] = user['full_name']
        return jsonify({
            'message': 'Login successful',
            'user': {
                'name': user['full_name'],
                'email': user['email']
            }
        }), 200
    
    return jsonify({'error': 'Invalid email or password'}), 401


def _read_number(data, field, minimum, maximum):
    try:
        value = float(data[field])
    except (KeyError, TypeError, ValueError):
        raise ValueError(f'{field.replace("_", " ").capitalize()} must be a number.')

    if not math.isfinite(value) or value < minimum or value > maximum:
        raise ValueError(f'{field.replace("_", " ").capitalize()} must be between {minimum} and {maximum}.')
    return value


def calculate_prediction(data):
    food_key = str(data.get('food_type', '')).strip().lower()
    profile = FOOD_PROFILES.get(food_key)
    if not profile:
        raise ValueError('Choose a supported food type.')

    temperature = _read_number(data, 'temperature', -20, 60)
    humidity = _read_number(data, 'humidity', 0, 100)
    storage_days = _read_number(data, 'storage_days', 0, 365)

    storage_condition = data.get('storage_condition')
    if storage_condition not in ('refrigerated', 'room'):
        raise ValueError('Choose a valid storage condition.')

    initial_freshness = data.get('initial_freshness')
    if initial_freshness not in ('fresh', 'old'):
        raise ValueError('Choose a valid initial freshness.')

    packaging_type = data.get('packaging_type')
    if packaging_type not in ('plastic', 'paper'):
        raise ValueError('Choose a valid packaging type.')

    expected_days = profile['refrigerated_days'] if storage_condition == 'refrigerated' else profile['room_days']
    temperature_penalty = 0
    if storage_condition == 'refrigerated':
        temperature_penalty = max(0, temperature - 5) * 2 + max(0, -temperature) * 1.5
    else:
        temperature_penalty = max(0, temperature - 27) * 1.5 + max(0, 10 - temperature)

    humidity_penalty = max(0, humidity - 90) * 0.5 + max(0, 20 - humidity) * 0.25
    freshness_penalty = 18 if initial_freshness == 'old' else 0
    storage_points = (storage_days / expected_days) * 90 * profile['risk_sensitivity']
    risk_score = round(min(
        99,
        max(1, 8 + storage_points
            + temperature_penalty + humidity_penalty + freshness_penalty)
    ))

    if risk_score < 35:
        status = 'Fresh'
        recommendation = 'Continue storing under suitable conditions and check before use.'
    elif risk_score < 70:
        status = 'Near Spoilage'
        recommendation = 'Use soon and keep under suitable storage conditions.'
    else:
        status = 'Spoiled'
        recommendation = 'Do not rely on this estimate alone; inspect the food and follow food-safety guidance.'

    remaining_days = max(0, round(
        expected_days - storage_days * profile['risk_sensitivity']
        - temperature_penalty * 0.2 - freshness_penalty * 0.15
    ))
    return {
        'food_type': profile['name'],
        'food_key': food_key,
        'food_image': profile['image'],
        'category': profile['category'],
        'temperature': temperature,
        'humidity': humidity,
        'storage_days': storage_days,
        'packaging_type': packaging_type,
        'storage_condition': storage_condition,
        'initial_freshness': initial_freshness,
        'risk_breakdown': {
            'base_points': 8,
            'expected_shelf_life_days': expected_days,
            'storage_points': round(storage_points, 1),
            'temperature_points': round(temperature_penalty, 1),
            'humidity_points': round(humidity_penalty, 1),
            'freshness_points': freshness_penalty
        },
        'risk_score': risk_score,
        'status': status,
        'shelf_life': f'{remaining_days} Days',
        'recommendation': recommendation,
        'timestamp': datetime.datetime.utcnow()
    }


def serialize_prediction(prediction):
    timestamp = prediction['timestamp']
    food_name = prediction['food_type']
    food_key = next(
        (key for key, profile in FOOD_PROFILES.items()
         if profile['name'].lower() == str(food_name).strip().lower()),
        prediction.get('food_key', str(food_name).strip().lower())
    )
    profile = FOOD_PROFILES.get(food_key)
    food_image = profile['image'] if profile else prediction.get('food_image', 'fresh-vegetables.jpg')
    return {
        'id': str(prediction['_id']) if prediction.get('_id') else None,
        'food_type': food_name,
        'food_key': food_key,
        'food_image': url_for('static', filename=f"images/{food_image}"),
        'temperature': prediction.get('temperature'),
        'humidity': prediction.get('humidity'),
        'storage_days': prediction.get('storage_days'),
        'packaging_type': prediction.get('packaging_type'),
        'storage_condition': prediction.get('storage_condition'),
        'initial_freshness': prediction.get('initial_freshness'),
        'risk_breakdown': prediction.get('risk_breakdown', {}),
        'risk_score': prediction['risk_score'],
        'status': prediction['status'],
        'shelf_life': prediction['shelf_life'],
        'recommendation': prediction.get('recommendation', ''),
        'timestamp': timestamp.isoformat() + 'Z'
    }


@app.route('/api/predict', methods=['POST'])
def predict():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'error': 'A JSON prediction request is required.'}), 400

    try:
        prediction_result = calculate_prediction(data)
    except ValueError as error:
        return jsonify({'error': str(error)}), 400

    prediction_result['user_id'] = session['user_id']
    inserted = mongo.db.predictions.insert_one(prediction_result)
    prediction_result['_id'] = inserted.inserted_id
    return jsonify(serialize_prediction(prediction_result)), 201


@app.route('/api/predictions', methods=['GET'])
def get_predictions():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401

    records = mongo.db.predictions.find(
        {'user_id': session['user_id']}
    ).sort('timestamp', -1).limit(100)
    return jsonify([serialize_prediction(record) for record in records]), 200


@app.route('/api/predictions/<prediction_id>', methods=['DELETE'])
def delete_prediction(prediction_id):
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    if not ObjectId.is_valid(prediction_id):
        return jsonify({'error': 'Invalid prediction ID.'}), 400

    result = mongo.db.predictions.delete_one({
        '_id': ObjectId(prediction_id),
        'user_id': session['user_id']
    })
    if result.deleted_count == 0:
        return jsonify({'error': 'Prediction not found.'}), 404
    return jsonify({'message': 'Prediction deleted.'}), 200

@app.route('/api/stats', methods=['GET'])
def get_stats():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    
    records = list(mongo.db.predictions.find(
        {'user_id': session['user_id']},
        {'status': 1, 'food_key': 1, 'food_type': 1}
    ))
    total = len(records)
    status_counts = {'Fresh': 0, 'Near Spoilage': 0, 'Spoiled': 0}
    category_counts = {'vegetables': 0, 'fruits': 0, 'dairy': 0, 'bakery': 0}
    for record in records:
        status = record.get('status')
        if status in status_counts:
            status_counts[status] += 1
        profile = FOOD_PROFILES.get(record.get('food_key', str(record.get('food_type', '')).lower()))
        if profile:
            category_counts[profile['category']] += 1

    stats = {
        'total': total,
        'fresh': status_counts['Fresh'],
        'near_spoilage': status_counts['Near Spoilage'],
        'spoiled': status_counts['Spoiled'],
        'categories': category_counts
    }
    return jsonify(stats), 200

@app.route('/logout')
def logout():
    session.clear()
    return jsonify({'message': 'Logged out'}), 200

if __name__ == '__main__':
    app.run(debug=True, port=5000)
