import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
import pickle
import os

# --- Paths (works with your project layout) ---
BASE_DIR = os.path.dirname(__file__)          # backend/
DATASET_PATH = os.path.join(os.path.dirname(BASE_DIR), "dataset", "urls_small.csv")
MODEL_PATH = os.path.join(BASE_DIR, "model.pkl")

# --- Check dataset exists ---
if not os.path.exists(DATASET_PATH):
    raise FileNotFoundError(f"Dataset not found at: {DATASET_PATH}\n"
                            f"Make sure the file is located at project_root/dataset/urls_small.csv")

# --- Load dataset ---
df = pd.read_csv(DATASET_PATH)

# --- Validate required columns (adjust names if your CSV differs) ---
required_cols = ["length", "num_dots", "num_dashes", "has_https", "has_suspicious_words", "label"]
missing = [c for c in required_cols if c not in df.columns]
if missing:
    raise ValueError(f"The dataset is missing these required columns: {missing}\n"
                     f"Required columns: {required_cols}")

# --- Prepare features and label ---
X = df[["length", "num_dots", "num_dashes", "has_https", "has_suspicious_words"]]
y = df["label"]

# --- Train/test split ---
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# --- Train Random Forest ---
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(X_train, y_train)

# --- Evaluate ---
accuracy = model.score(X_test, y_test)
print(f"✅ Model trained successfully! Test Accuracy: {accuracy * 100:.2f}%")

# --- Save model (overwrites existing model.pkl) ---
with open(MODEL_PATH, "wb") as f:
    pickle.dump(model, f)

print(f"💾 Trained model saved to: {MODEL_PATH}")