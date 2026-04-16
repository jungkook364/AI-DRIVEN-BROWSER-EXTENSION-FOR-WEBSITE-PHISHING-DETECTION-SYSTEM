from flask import Flask, request, jsonify
from flask_cors import CORS
import pickle
import numpy as np
import os

app = Flask(__name__)
CORS(app)  # ✅ This line enables cross-origin requests (Chrome extension → Flask)

model_path = os.path.join(os.path.dirname(__file__), "model.pkl")
with open(model_path, "rb") as f:
    model = pickle.load(f)

def extract_features(url):
    features = []
    features.append(len(url))
    features.append(url.count("."))
    features.append(url.count("-"))
    features.append(1 if "https" in url else 0)
    suspicious_words = ["login","secure","update","free","verify","bank"]
    features.append(1 if any(word in url.lower() for word in suspicious_words) else 0)
    return np.array(features).reshape(1, -1)

@app.route("/predict", methods=["POST"])
def predict():
    data = request.get_json()
    url = data.get("url")
    if not url:
        return jsonify({"error": "No URL provided"}), 400
    features = extract_features(url)
    prediction = model.predict(features)[0]
    result = "phishing" if prediction == 1 else "legitimate"
    return jsonify({"url": url, "prediction": result})

if __name__ == "__main__":
    app.run(port=5000, debug=True)