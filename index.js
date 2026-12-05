const express = require('express');
const cors = require('cors');
const { MongoClient } = require('mongodb');
const path = require('path');

const app = express();
app.use(cors());

const uri1 = process.env.MONGO_URI_1; 
const uri2 = process.env.MONGO_URI_2; 
const uri3 = process.env.MONGO_URI_3; 

const client1 = new MongoClient(uri1);
const client2 = new MongoClient(uri2);
const client3 = new MongoClient(uri3);

let cachedCol1 = null, cachedCol2 = null, cachedCol3 = null;

async function getDBs() {
  if (!cachedCol1) { await client1.connect(); cachedCol1 = client1.db("forensic").collection("records"); }
  if (!cachedCol2) { await client2.connect(); cachedCol2 = client2.db("forensic").collection("records"); }
  if (!cachedCol3) { await client3.connect(); cachedCol3 = client3.db("forensic").collection("records"); }
  return { col1: cachedCol1, col2: cachedCol2, col3: cachedCol3 };
}

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ================= UNIVERSAL SMART SEARCH =================
app.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ error: 'q do' });

  const digits = q.replace(/\D/g, '');
  // Agar 6 se zyada digits hain, toh isko number search maanenge
  const isNumber = digits.length >= 6 && digits.length / q.length > 0.5;

  try {
    const { col1, col2, col3 } = await getDBs();
    
    let query = {};
    
    if (isNumber) {
      // 🔥 NUMBER SEARCH (Sabhi formats handle karega)
      query = {
        $or: [
          // Capital Mobile
          { Mobile: Number(digits) },
          { Mobile: digits },
          { Mobile: `+91${digits}` },
          { Mobile: { $regex: digits + '$' } },
          // Small mobile
          { mobile: Number(digits) },
          { mobile: digits },
          { mobile: `+91${digits}` },
          { mobile: { $regex: digits + '$' } }
        ]
      };
    } else {
      // 🔥 NAME SEARCH (Capital, Small, aur Extra Spaces handle karega)
      // Ye regex "Mina  Devi" aur "Mina Devi" dono ko match karega
      const nameRegex = new RegExp(q.split(/\s+/).join('.*'), 'i'); 
      
      query = {
        $or: [
          { Name: { $regex: nameRegex } },
          { name: { $regex: nameRegex } },
          { Address: { $regex: nameRegex } },  // Address me bhi dhoondh lega
          { address: { $regex: nameRegex } }
        ]
      };
    }

    // Teeno databases me parallel search
    const results = await Promise.allSettled([
      col1.find(query).limit(10).toArray(),
      col2.find(query).limit(10).toArray(),
      col3.find(query).limit(10).toArray()
    ]);

    let finalResults = [];

    if (results[0].status === 'fulfilled') finalResults.push(...results[0].value);
    if (results[1].status === 'fulfilled') finalResults.push(...results[1].value);
    if (results[2].status === 'fulfilled') finalResults.push(...results[2].value);

    if (finalResults.length === 0) {
      return res.json({ query: q, found: false, count: 0, message: 'Data nahi mila' });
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

module.exports = app;
