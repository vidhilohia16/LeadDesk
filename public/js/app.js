// Main frontend application script
document.addEventListener('DOMContentLoaded', () => {
  const currentPath = window.location.pathname;

  if (currentPath === '/' || currentPath === '/index.html') {
    initLandingPage();
  } else if (currentPath === '/admin' || currentPath === '/admin.html') {
    initAdminPage();
  }
});

// ================= LANDING PAGE LOGIC =================
function initLandingPage() {
  const form = document.getElementById('lead-form');
  const submitBtn = document.getElementById('submit-btn');
  const serverErrorBanner = document.getElementById('server-error-banner');
  const formContainer = document.getElementById('form-container');

  // Input elements
  const inputs = {
    name: document.getElementById('name'),
    email: document.getElementById('email'),
    budgetRange: document.getElementById('budgetRange'),
    message: document.getElementById('message')
  };

  // Real-time client-side validation
  function validateField(field) {
    const value = inputs[field].value.trim();
    let isValid = true;

    if (field === 'name') {
      isValid = value.length >= 2;
    } else if (field === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      isValid = emailRegex.test(value);
    } else if (field === 'budgetRange') {
      isValid = value !== '';
    } else if (field === 'message') {
      isValid = value.length >= 10;
    }

    if (isValid) {
      inputs[field].classList.remove('is-invalid');
    } else {
      inputs[field].classList.add('is-invalid');
    }

    return isValid;
  }

  // Attach input events for live validation feedback
  Object.keys(inputs).forEach(field => {
    inputs[field].addEventListener('input', () => validateField(field));
    if (field === 'budgetRange') {
      inputs[field].addEventListener('change', () => validateField(field));
    }
  });

  // Handle form submission
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    serverErrorBanner.style.display = 'none';

    // Validate all fields first
    let isAllValid = true;
    Object.keys(inputs).forEach(field => {
      const ok = validateField(field);
      if (!ok) isAllValid = false;
    });

    if (!isAllValid) return;

    // Set loading state
    submitBtn.disabled = true;
    const btnText = submitBtn.querySelector('span');
    const originalText = btnText.textContent;
    btnText.textContent = 'Submitting Inquiries...';

    // Prepare payload
    const payload = {
      name: inputs.name.value.trim(),
      email: inputs.email.value.trim(),
      budgetRange: inputs.budgetRange.value,
      message: inputs.message.value.trim()
    };

    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (response.ok) {
        // Show success state screen
        formContainer.innerHTML = `
          <div class="success-state">
            <div class="success-icon">
              <i data-lucide="check-circle-2"></i>
            </div>
            <h2 style="font-size: 1.5rem; margin-bottom: 0.5rem;">Inquiry Received!</h2>
            <p style="color: var(--text-secondary); margin-bottom: 1.5rem;">Thank you, ${payload.name}. Our partnership team will review your budget and request and follow up shortly.</p>
            <button class="btn btn-secondary" onclick="window.location.reload()" style="display:inline-flex; width:auto;">
              Submit Another Inquiry
            </button>
          </div>
        `;
        lucide.createIcons();
      } else {
        // Handle server side validation errors
        if (data.errors) {
          Object.keys(data.errors).forEach(field => {
            if (inputs[field]) {
              inputs[field].classList.add('is-invalid');
              const feedback = document.getElementById(`${field}-error`);
              if (feedback) feedback.textContent = data.errors[field];
            }
          });
          serverErrorBanner.textContent = 'Validation error. Please correct the fields highlighted in red.';
        } else {
          serverErrorBanner.textContent = data.error || 'Server error. Please try again later.';
        }
        serverErrorBanner.style.display = 'block';
      }
    } catch (err) {
      console.error(err);
      serverErrorBanner.textContent = 'Network error. Failed to reach server.';
      serverErrorBanner.style.display = 'block';
    } finally {
      submitBtn.disabled = false;
      btnText.textContent = originalText;
    }
  });
}


// ================= ADMIN PAGE LOGIC =================
function initAdminPage() {
  const loginSection = document.getElementById('login-section');
  const dashboardSection = document.getElementById('dashboard-section');
  
  // Auth Form Elements
  const loginForm = document.getElementById('login-form');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const loginError = document.getElementById('login-error');
  const adminUserDisplay = document.getElementById('admin-user-display');
  const logoutBtn = document.getElementById('logout-btn');

  // Leads Grid/Table Elements
  const leadsList = document.getElementById('leads-list');
  const emptyState = document.getElementById('empty-state');
  const searchInput = document.getElementById('search-input');
  const statusFilter = document.getElementById('status-filter');

  // Stats Elements
  const stats = {
    total: document.getElementById('stat-total'),
    new: document.getElementById('stat-new'),
    contacted: document.getElementById('stat-contacted'),
    closed: document.getElementById('stat-closed')
  };

  let allLeads = [];

  // Check auth status on page load
  async function checkAuth() {
    try {
      const response = await fetch('/api/admin/me');
      const data = await response.json();
      
      if (data.loggedIn) {
        showDashboard(data.user.username);
      } else {
        showLogin();
      }
    } catch (err) {
      console.error('Auth verification failed:', err);
      showLogin();
    }
  }

  function showLogin() {
    dashboardSection.style.display = 'none';
    loginSection.style.display = 'block';
    loginError.style.display = 'none';
  }

  function showDashboard(username) {
    loginSection.style.display = 'none';
    dashboardSection.style.display = 'block';
    adminUserDisplay.textContent = username;
    fetchLeads();
  }

  // Handle Login form submission
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.style.display = 'none';

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();

      if (response.ok) {
        showDashboard(data.user.username);
        // Clear login form fields
        usernameInput.value = '';
        passwordInput.value = '';
      } else {
        loginError.textContent = data.error || 'Authentication failed.';
        loginError.style.display = 'block';
      }
    } catch (err) {
      loginError.textContent = 'Server connection error.';
      loginError.style.display = 'block';
    }
  });

  // Handle Logout action
  logoutBtn.addEventListener('click', async () => {
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST' });
      if (response.ok) {
        showLogin();
      }
    } catch (err) {
      console.error('Logout error:', err);
    }
  });

  // Fetch leads from API
  async function fetchLeads() {
    try {
      const response = await fetch('/api/admin/leads');
      const data = await response.json();

      if (response.ok) {
        allLeads = data.leads;
        renderDashboard();
      } else {
        console.error('Failed to load leads:', data.error);
        if (response.status === 401) {
          showLogin();
        }
      }
    } catch (err) {
      console.error('Error fetching leads:', err);
    }
  }

  // Render Dashboard stats and list
  function renderDashboard() {
    // 1. Calculate and update stats from full dataset
    let counts = { total: 0, new: 0, contacted: 0, closed: 0 };
    allLeads.forEach(lead => {
      counts.total++;
      if (lead.status === 'New') counts.new++;
      if (lead.status === 'Contacted') counts.contacted++;
      if (lead.status === 'Closed') counts.closed++;
    });

    stats.total.textContent = counts.total;
    stats.new.textContent = counts.new;
    stats.contacted.textContent = counts.contacted;
    stats.closed.textContent = counts.closed;

    // 2. Filter list based on search and dropdown filter inputs
    const searchQuery = searchInput.value.trim().toLowerCase();
    const filterStatus = statusFilter.value;

    let filtered = allLeads.filter(lead => {
      const matchesStatus = !filterStatus || lead.status === filterStatus;
      const matchesSearch = !searchQuery || 
        (lead.name && lead.name.toLowerCase().includes(searchQuery)) ||
        (lead.email && lead.email.toLowerCase().includes(searchQuery)) ||
        (lead.message && lead.message.toLowerCase().includes(searchQuery));
      
      return matchesStatus && matchesSearch;
    });

    // 3. Render items into table
    leadsList.innerHTML = '';
    
    if (filtered.length === 0) {
      emptyState.style.display = 'block';
      document.getElementById('leads-table').style.display = 'none';
    } else {
      emptyState.style.display = 'none';
      document.getElementById('leads-table').style.display = 'table';

      filtered.forEach(lead => {
        const row = document.createElement('tr');
        
        // Format Date
        const date = new Date(lead.createdAt);
        const dateStr = date.toLocaleDateString(undefined, { 
          month: 'short', 
          day: 'numeric', 
          year: 'numeric' 
        }) + '<br><span style="font-size:0.75rem;">' + date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) + '</span>';

        // Select Status class
        const statusClass = `status-${lead.status.toLowerCase()}`;

        row.innerHTML = `
          <td><span class="lead-date">${dateStr}</span></td>
          <td>
            <div class="lead-name">${escapeHtml(lead.name)}</div>
            <div class="lead-email">${escapeHtml(lead.email)}</div>
          </td>
          <td><span class="budget-badge">${escapeHtml(lead.budgetRange)}</span></td>
          <td><div class="lead-message">${escapeHtml(lead.message)}</div></td>
          <td>
            <select class="status-select ${statusClass}" data-id="${lead.id}">
              <option value="New" ${lead.status === 'New' ? 'selected' : ''}>New</option>
              <option value="Contacted" ${lead.status === 'Contacted' ? 'selected' : ''}>Contacted</option>
              <option value="Closed" ${lead.status === 'Closed' ? 'selected' : ''}>Closed</option>
            </select>
          </td>
        `;

        leadsList.appendChild(row);
      });

      // Attach event listeners to status selects
      document.querySelectorAll('.status-select').forEach(select => {
        select.addEventListener('change', async (e) => {
          const leadId = e.target.getAttribute('data-id');
          const newStatus = e.target.value;
          await updateLeadStatus(leadId, newStatus, e.target);
        });
      });
    }
  }

  // Update lead status through API
  async function updateLeadStatus(id, status, selectElement) {
    try {
      // Disable select temporarily
      selectElement.disabled = true;

      const response = await fetch(`/api/admin/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });

      const data = await response.json();

      if (response.ok) {
        // Update local memory
        const lead = allLeads.find(l => l.id == id || l.id === parseInt(id, 10));
        if (lead) {
          lead.status = status;
        }
        
        // Re-render dashboard statistics and classes
        renderDashboard();
      } else {
        alert('Failed to update status: ' + (data.error || 'Unknown error'));
        // Revert UI selection
        fetchLeads();
      }
    } catch (err) {
      console.error(err);
      alert('Network error updating status.');
      fetchLeads();
    } finally {
      selectElement.disabled = false;
    }
  }

  // Attach search and filter event listeners
  searchInput.addEventListener('input', renderDashboard);
  statusFilter.addEventListener('change', renderDashboard);

  // Initial check
  checkAuth();
}

// Utility to escape HTML and prevent XSS injection
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
