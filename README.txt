# AI Phishing Detection Extension

## How to Run

1. Install dependencies:
   pip install -r backend/requirements.txt

2. Start backend server:
   python backend/app.py

3. Open Chrome -> chrome://extensions
   - Enable Developer Mode
   - Load unpacked -> select 'extension' folder

4. Browse websites:
   - Green icon = Legitimate
   - Red icon = Phishing

Dataset for testing is inside dataset/urls_small.csv
