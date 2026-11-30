const express = require('express');
const cors = require('cors');
const { MongoClient } = require('mongodb');
const path = require('path');

const app = express();
app.use(cors());

// Vercel Environment Variable se URI aayega
const uri = process.env.MONGODB_URI; 
const client = new MongoClient(uri);

// Vercel Serverless ke liye global cache (Connection limit se bachne ke liye)
let cachedDb = null;

async function getDB() {
  if (cachedDb) return cachedDb;
  await client.connect();
  cachedDb = client.db("forensic").collection("records");
  return cachedDb;
}

// ================= HTML PAGE SERVE =================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ================= API ROUTES =================

// 1. Number Search
app.get('/number/:num', async (req, res) => {
  try {
    const collection = await getDB();
    const digits = req.params.num.replace(/\D/g, ''); // Sirf digits nikalna
    
    const results = await collection.find({
      $or: [
        { Mobile: parseInt(digits) },
        { Mobile: digits },
        { Mobile: { $regex: digits + '$' } }
      ]
    }).limit(20).toArray();
    
    res.json({ query: req.params.num, count: results.length, data: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Name Search
app.get('/name/:name', async (req, res) => {
  try {
    const collection = await getDB();
    const results = await collection.find({
      Name: { $regex: req.params.name, $options: 'i' } // Case-insensitive
    }).limit(30).toArray();
    
    res.json({ query: req.params.name, count: results.length, data: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Smart Search (Number ya Name dono)
app.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ error: 'q do. Example: /search?q=9852025375' });

  const digits = q.replace(/\D/g, '');
  const isNumber = digits.length >= 6 && digits.length / q.length > 0.7;

  try {
    const collection = await getDB();
    let results = [];

    if (isNumber) {
      results = await collection.find({
        $or: [
          { Mobile: parseInt(digits) },
          { Mobile: digits },
          { Mobile: { $regex: digits + '$' } }
        ]
      }).limit(20).toArray();
    } else {
      results = await collection.find({
        Name: { $regex: q, $options: 'i' }
      }).limit(30).toArray();
    }

    if (results.length === 0) {
      return res.json({ query: q, found: false, count: 0, message: 'Data me nahi hai' });
    }

    res.json({
      query: q,
      type: isNumber ? 'number' : 'name',
      found: true,
      count: results.length,
      data: results
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Vercel ke liye export zaroori hai
module.exports = app;
