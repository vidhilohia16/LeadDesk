const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

// Config path for local JSON DB
const LOCAL_DB_PATH = path.join(__dirname, 'db.json');

// Check if Supabase configuration is active
const isSupabaseConfigured = () => {
  return process.env.SUPABASE_URL && process.env.SUPABASE_KEY;
};

let supabase = null;
if (isSupabaseConfigured()) {
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
}

// Helper to read local JSON DB
function readLocalDb() {
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    return { leads: [], users: [] };
  }
  try {
    const data = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
    return JSON.parse(data || '{"leads": [], "users": []}');
  } catch (err) {
    console.error('Error reading local JSON database:', err);
    return { leads: [], users: [] };
  }
}

// Helper to write local JSON DB
function writeLocalDb(data) {
  try {
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing local JSON database:', err);
  }
}

// Initialize database (Supabase or Local JSON)
async function initDb() {
  const defaultAdminUsername = 'admin';
  const defaultAdminPassword = 'Password123!';
  const hashedPassword = await bcrypt.hash(defaultAdminPassword, 10);

  if (isSupabaseConfigured()) {
    console.log('Using database backend: Supabase Cloud Database');
    // Note: In a production Supabase project, table creation would typically be done
    // through the Supabase dashboard or migrations. We'll verify and attempt to log status.
    // Let's seed a default admin in our users table if it's empty/accessible.
    try {
      const { data: users, error } = await supabase
        .from('users')
        .select('*')
        .limit(1);

      if (error) {
        console.warn('Supabase users check warning (Tables might not be initialized yet):', error.message);
        console.warn('Ensure you run the SQL schema in the Supabase console. See README.md.');
      } else if (!users || users.length === 0) {
        // Seed default user
        const { error: insertError } = await supabase
          .from('users')
          .insert([{ username: defaultAdminUsername, password_hash: hashedPassword }]);
        if (insertError) {
          console.error('Failed to seed default admin in Supabase:', insertError.message);
        } else {
          console.log(`Seeded default admin user to Supabase: "${defaultAdminUsername}" / "${defaultAdminPassword}"`);
        }
      }
    } catch (err) {
      console.error('Supabase init error:', err);
    }
  } else {
    console.log(`Using database backend: Local JSON File Database (${LOCAL_DB_PATH})`);
    const db = readLocalDb();
    let updated = false;
    if (!db.leads) {
      db.leads = [];
      updated = true;
    }
    if (!db.users) {
      db.users = [];
      updated = true;
    }
    if (db.users.length === 0) {
      db.users.push({
        id: 1,
        username: defaultAdminUsername,
        passwordHash: hashedPassword,
        createdAt: new Date().toISOString()
      });
      updated = true;
      console.log(`Seeded default admin user to local DB: "${defaultAdminUsername}" / "${defaultAdminPassword}"`);
    }
    if (updated) {
      writeLocalDb(db);
    }
  }
}

// Create a new lead submission
async function createLead({ name, email, budgetRange, message }) {
  const newLead = {
    name,
    email,
    budgetRange,
    message,
    status: 'New',
    createdAt: new Date().toISOString()
  };

  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('leads')
      .insert([newLead])
      .select()
      .single();

    if (error) throw new Error(error.message);
    return data;
  } else {
    const db = readLocalDb();
    newLead.id = db.leads.length > 0 ? Math.max(...db.leads.map(l => l.id)) + 1 : 1;
    db.leads.push(newLead);
    writeLocalDb(db);
    return newLead;
  }
}

// Retrieve leads with optional search and status filtering
async function getLeads({ search, status }) {
  if (isSupabaseConfigured()) {
    let query = supabase.from('leads').select('*').order('createdAt', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    if (search) {
      // Simple OR filter for name, email, or message
      query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,message.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  } else {
    const db = readLocalDb();
    let leads = [...db.leads];

    // Filter by status
    if (status) {
      leads = leads.filter(l => l.status === status);
    }

    // Filter by search
    if (search) {
      const q = search.toLowerCase();
      leads = leads.filter(
        l =>
          (l.name && l.name.toLowerCase().includes(q)) ||
          (l.email && l.email.toLowerCase().includes(q)) ||
          (l.message && l.message.toLowerCase().includes(q))
      );
    }

    // Sort by createdAt descending
    leads.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return leads;
  }
}

// Update lead status
async function updateLeadStatus(id, status) {
  const validStatuses = ['New', 'Contacted', 'Closed'];
  if (!validStatuses.includes(status)) {
    throw new Error('Invalid status value');
  }

  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('leads')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);
    return data;
  } else {
    const db = readLocalDb();
    const leadId = parseInt(id, 10);
    const lead = db.leads.find(l => l.id === leadId);
    if (!lead) {
      throw new Error('Lead not found');
    }
    lead.status = status;
    writeLocalDb(db);
    return lead;
  }
}

// Retrieve user by username for auth validation
async function getUserByUsername(username) {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('username', username)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      id: data.id,
      username: data.username,
      passwordHash: data.password_hash
    };
  } else {
    const db = readLocalDb();
    const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
    return user || null;
  }
}

module.exports = {
  initDb,
  createLead,
  getLeads,
  updateLeadStatus,
  getUserByUsername
};
