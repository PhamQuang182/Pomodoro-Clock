from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os
import base64
from requests import post, get
import json

load_dotenv()
app = Flask(__name__)
CORS(app)

client_id = os.getenv("CLIENT_ID")
client_secret = os.getenv("CLIENT_SECRET")

def get_token():
    auth_string = client_id + ":" + client_secret
    auth_bytes = auth_string.encode("utf-8")
    auth_base64 = str(base64.b64encode(auth_bytes), "utf-8")
    url = "https://accounts.spotify.com/api/token"
    headers = {
        "Authorization": "Basic " + auth_base64,
        "Content-Type": "application/x-www-form-urlencoded",
    }
    data = {"grant_type": "client_credentials"}
    result = post(url, headers=headers, data=data)
    json_result = json.loads(result.content)
    token = json_result["access_token"]
    return token

def get_auth_header(token):
    return {
        "Authorization": "Bearer " + token
    }

@app.route('/search', methods=['GET'])
def search():
    query = request.args.get('q')
    if not query:
        return jsonify({"error": "Missing query"}), 400
    try:
        token = get_token()
        url = "https://api.spotify.com/v1/search"
        headers = get_auth_header(token)
        params = {
            "q": query,
            "type": "track",
            "limit": 10
        }
        result = get(url, headers=headers, params=params)
        print("Spotify API status:", result.status_code)
        print("Spotify API response:", result.text)
        return jsonify(result.json()), result.status_code
    except Exception as e:
        print("Error:", e)
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True)