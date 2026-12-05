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

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// 🔍 TESTING ROUTE: Isko browser me kholna
app.get('/test', async (req, res) => {
  let report = {};

  // Check DB 1
  try {
    await client1.connect();
    const count1 = await client1.db("forensic").collection("records").countDocuments();
    report.Account_1 = `✅ Connected | Total Records: ${count1}`;
    await client1.close();
  } catch (err) {
    report.Account_1 = `❌ Error: ${err.message}`;
  }

  // Check DB 2
  try {
    await client2.connect();
    const count2 = await client2.db("forensic").collection("records").countDocuments();
    report.Account_2 = `✅ Connected | Total Records: ${count2}`;
    await client2.close();
  } catch (err) {
    report.Account_2 = `❌ Error: ${err.message}`;
  }

  // Check DB 3
  try {
    await client3.connect();
    const count3 = await client3.db("forensic").collection("records").countDocuments();
    report.Account_3 = `✅ Connected | Total Records: ${count3}`;
    await client3.close();
  } catch (err) {
    report.Account_3 = `❌ Error: ${err.message}`;
  }

  res.json(report);
});

// ================= MAIN SEARCH API =================
app.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ error: 'q do' });

  const digits = q.replace(/\D/g, '');
  const isNumber = digits.length >= 6 && digits.length / q.length > 0.7;

  let query = {};
  if (isNumber) {
    query = { $or: [ { Mobile: parseInt(digits) }, { Mobile: digits }, { Mobile: { $regex: digits + '$' } } ] };
  } else {
    query = { Name: { $regex: q, $options: 'i' } };
  }

  let finalResults = [];
  let debugInfo = []; // Debugging ke liye

  try {
    // Account 1
    await client1.connect();
    const res1 = await client1.db("forensic").collection("records").find(query).limit(10).toArray();
    finalResults.push(...res1);
    await client1.close();

    // Account 2
    await client2.connect();
    const res2 = await client2.db("forensic").collection("records").find(query).limit(10).toArray();
    finalResults.push(...res2);
    await client2.close();

    // Account 3
    await client3.connect();
    const res3 = await client3.db("forensic").collection("records").find(query).limit(10).toArray();
    finalResults.push(...res3);
    await client3.close();

    res.json({
      query: q,
      found: finalResults.length > 0,
      count: finalResults.length,
      data: finalResults
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = app;
