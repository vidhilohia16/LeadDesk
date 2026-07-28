require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS
app.use(cors());

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static assets from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Configure Session Middleware
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'leaddesk-super-secret-key-1982',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false, // Set to true if running over HTTPS in production
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
  })
);

// Middleware to protect admin routes
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized. Please login.' });
  }
}

// Initialize database tables
db.initDb().then(() => {
  console.log('Database initialized successfully.');
}).catch((err) => {
  console.error('Failed to initialize database:', err);
});

// Helper for email regex validation
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ================= API ENDPOINTS =================

// 1. Submit lead (Public page)
app.post('/api/leads', async (req, res) => {
  const { name, email, budgetRange, message } = req.body;

  // Server-side validation
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters long.';
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = 'Please provide a valid email address.';
  }
  const allowedBudgets = ['< $5k', '$5k - $10k', '$10k - $25k', '$25k+'];
  if (!budgetRange || !allowedBudgets.includes(budgetRange)) {
    errors.budgetRange = 'Please select a valid budget range.';
  }
  if (!message || message.trim().length < 10) {
    errors.message = 'Message must be at least 10 characters long.';
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  try {
    const lead = await db.createLead({
      name: name.trim(),
      email: email.trim(),
      budgetRange,
      message: message.trim()
    });
    return res.status(201).json({ success: true, lead });
  } catch (err) {
    console.error('Error saving lead:', err);
    return res.status(500).json({ error: 'Server error saving submission. Please try again.' });
  }
});

// 2. Admin Authentication Login
app.post('/api/admin/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  try {
    const user = await db.getUserByUsername(username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    // Set session data
    req.session.userId = user.id;
    req.session.username = user.username;

    return res.json({ success: true, user: { username: user.username } });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// 3. Admin Logout
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to logout.' });
    }
    res.clearCookie('connect.sid');
    return res.json({ success: true });
  });
});

// 4. Validate auth status / check me
app.get('/api/admin/me', (req, res) => {
  if (req.session && req.session.userId) {
    return res.json({ loggedIn: true, user: { username: req.session.username } });
  }
  return res.json({ loggedIn: false });
});

// 5. Get leads list (Admin only)
app.get('/api/admin/leads', requireAuth, async (req, res) => {
  const { search, status } = req.query;
  try {
    const leads = await db.getLeads({ search, status });
    return res.json({ success: true, leads });
  } catch (err) {
    console.error('Error fetching leads:', err);
    return res.status(500).json({ error: 'Failed to fetch leads.' });
  }
});

// 6. Update lead status (Admin only)
app.patch('/api/admin/leads/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const updatedLead = await db.updateLeadStatus(id, status);
    return res.json({ success: true, lead: updatedLead });
  } catch (err) {
    console.error('Error updating lead status:', err);
    return res.status(400).json({ error: err.message });
  }
});

// Serve frontend route for /admin to serve admin.html
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Serve home route to public/index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
