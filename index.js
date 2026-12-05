const express = require('express');
const cors = require('cors');
const { MongoClient } = require('mongodb');
const path = require('path');

const app = express();
app.use(cors());

// Vercel Environment Variables se 3 URLs
const uri1 = process.env.MONGO_URI_1; 
const uri2 = process.env.MONGO_URI_2; 
const uri3 = process.env.MONGO_URI_3; 

const client1 = new MongoClient(uri1);
const client2 = new MongoClient(uri2);
const client3 = new MongoClient(uri3);

// Caching mechanism
let cachedCollection1 = null;
let cachedCollection2 = null;
let cachedCollection3 = null;

async function getDBs() {
  if (!cachedCollection1) {
    await client1.connect();
    cachedCollection1 = client1.db("forensic").collection("records");
  }
  if (!cachedCollection2) {
    await client2.connect();
    cachedCollection2 = client2.db("forensic").collection("records");
  }
  if (!cachedCollection3) {
    await client3.connect();
    cachedCollection3 = client3.db("forensic").collection("records");
  }
  return { col1: cachedCollection1, col2: cachedCollection2, col3: cachedCollection3 };
}

// ================= HTML PAGE SERVE =================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ================= API ROUTES =================

// 1. Smart Search (Main API)
app.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ error: 'q do. Example: /search?q=9852025375' });

  const digits = q.replace(/\D/g, '');
  const isNumber = digits.length >= 6 && digits.length / q.length > 0.7;

  try {
    const { col1, col2, col3 } = await getDBs();
    
    let query = {};
    if (isNumber) {
      query = {
        $or: [
          { Mobile: parseInt(digits) },
          { Mobile: digits },
          { Mobile: { $regex: digits + '$' } }
        ]
      };
    } else {
      query = { Name: { $regex: q, $options: 'i' } };
    }

    // Teeno databases me ek saath parallel search karo (Super Safe)
    const results = await Promise.allSettled([
      col1.find(query).limit(10).toArray(),
      col2.find(query).limit(10).toArray(),
      col3.find(query).limit(10).toArray()
    ]);

    let finalResults = [];

    // Jo database success hua hai, uska data add karo
    if (results[0].status === 'fulfilled') finalResults.push(...results[0].value);
    if (results[1].status === 'fulfilled') finalResults.push(...results[1].value);
    if (results[2].status === 'fulfilled') finalResults.push(...results[2].value);

    if (finalResults.length === 0) {
      return res.json({ query: q, found: false, count: 0, message: 'Data me nahi hai' });
    }

    res.json({
      query: q,
      type: isNumber ? 'number' : 'name',
      found: true,
      count: finalResults.length,
      data: finalResults
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Number Search
app.get('/number/:num', async (req, res) => {
  try {
    const { col1, col2, col3 } = await getDBs();
    const digits = req.params.num.replace(/\D/g, '');
    
    const query = {
      $or: [
        { Mobile: parseInt(digits) },
        { Mobile: digits },
        { Mobile: { $regex: digits + '$' } }
      ]
    };

    const results = await Promise.allSettled([
      col1.find(query).limit(10).toArray(),
      col2.find(query).limit(10).toArray(),
      col3.find(query).limit(10).toArray()
    ]);

    let finalResults = [];
    if (results[0].status === 'fulfilled') finalResults.push(...results[0].value);
    if (results[1].status === 'fulfilled') finalResults.push(...results[1].value);
    if (results[2].status === 'fulfilled') finalResults.push(...results[2].value);

    res.json({ query: req.params.num, count: finalResults.length, data: finalResults });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Name Search
app.get('/name/:name', async (req, res) => {
  try {
    const { col1, col2, col3 } = await getDBs();
    
    const query = { Name: { $regex: req.params.name, $options: 'i' } };

    const results = await Promise.allSettled([
      col1.find(query).limit(10).toArray(),
      col2.find(query).limit(10).toArray(),
      col3.find(query).limit(10).toArray()
    ]);

    let finalResults = [];
    if (results[0].status === 'fulfilled') finalResults.push(...results[0].value);
    if (results[1].status === 'fulfilled') finalResults.push(...results[1].value);
    if (results[2].status === 'fulfilled') finalResults.push(...results[2].value);

    res.json({ query: req.params.name, count: finalResults.length, data: finalResults });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = app;
