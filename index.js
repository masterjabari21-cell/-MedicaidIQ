require('dotenv').config();
const express = require('express');
const path = require('path');
const apiRoutes      = require('./routes/api');
const datasetRoutes  = require('./routes/datasets');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', apiRoutes);
app.use('/api/datasets', datasetRoutes);

app.get('/',           (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/enrollment', (req, res) => res.sendFile(path.join(__dirname, 'public', 'enrollment.html')));
app.get('/fraud',      (req, res) => res.sendFile(path.join(__dirname, 'public', 'fraud.html')));
app.get('/drugs',      (req, res) => res.sendFile(path.join(__dirname, 'public', 'drugs.html')));
app.get('/insights',   (req, res) => res.sendFile(path.join(__dirname, 'public', 'insights.html')));
app.get('/settings',   (req, res) => res.sendFile(path.join(__dirname, 'public', 'settings.html')));

if (require.main === module) {
  app.listen(PORT, () => console.log(`MedicaidIQ running at http://localhost:${PORT}`));
}

module.exports = app;
