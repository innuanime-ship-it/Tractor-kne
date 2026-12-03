import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import {
  Calculator,
  Users,
  Plus,
  Edit3,
  Trash2,
  ArrowLeft,
  LogOut,
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Tractor,
  Phone,
  MapPin,
  X
} from 'lucide-react';

// Helper: Today's date in YYYY-MM-DD for input[type="date"]
const getTodayISO = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now - offset).toISOString().split('T')[0];
};

// Helper: Convert YYYY-MM-DD to Indian DD/MM/YYYY
const formatIndianDate = (isoDate) => {
  if (!isoDate) return '';
  if (isoDate.includes('/')) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
};

// Helper: Convert DD/MM/YYYY back to YYYY-MM-DD for editing
const toISODate = (indianDate) => {
  if (!indianDate) return getTodayISO();
  if (indianDate.includes('-')) return indianDate;
  const [d, m, y] = indianDate.split('/');
  return `${y}-${m}-${d}`;
};

export default function App() {
  // Splash & Auth States
  const [showSplash, setShowSplash] = useState(true);
  const [currentUser, setCurrentUser] = useState(() => localStorage.getItem('tractor_kne_user') || '');
  const [loginUsername, setLoginUsername] = useState('User 1');
  const [loginCode, setLoginCode] = useState('');
  const [loginError, setLoginError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation & Exit Prompt
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'customers'
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Data States
  const [customers, setCustomers] = useState([]);
  const [workEntries, setWorkEntries] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  // Home Time Calculator States
  const [startHour, setStartHour] = useState('08');
  const [startMin, setStartMin] = useState('00');
  const [startPeriod, setStartPeriod] = useState('AM');
  const [endHour, setEndHour] = useState('09');
  const [endMin, setEndMin] = useState('15');
  const [endPeriod, setEndPeriod] = useState('AM');

  // Customer Search & Add Modal
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustVillage, setNewCustVillage] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  // Customer Picker Modal (when transferring time from Home calculator)
  const [showSelectCustomerModal, setShowSelectCustomerModal] = useState(false);

  // Add / Edit Work Form States
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [workDate, setWorkDate] = useState(getTodayISO());
  const [hourlyRate, setHourlyRate] = useState('900');
  const [workHours, setWorkHours] = useState('');
  const [workMinutes, setWorkMinutes] = useState('');
  const [description, setDescription] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('Baaki');
  const [submittingWork, setSubmittingWork] = useState(false);

  // 1. Splash Screen Timer (1.5s minimal loader)
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 1500);
    return () => clearTimeout(timer);
  }, []);

  // 2. Android Back Button / Exit Confirmation Handler
  useEffect(() => {
    window.history.pushState(null, '', window.location.href);
    const handlePopState = () => {
      if (selectedCustomer) {
        setSelectedCustomer(null);
        resetWorkForm();
        window.history.pushState(null, '', window.location.href);
      } else {
        setShowExitConfirm(true);
        window.history.pushState(null, '', window.location.href);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedCustomer]);

  // 3. Fetch Initial Data & Subscribe to Supabase Realtime
  useEffect(() => {
    if (!currentUser) return;

    fetchAllData();

    const channel = supabase
      .channel('tractor_kne_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tractor_customers' },
        () => {
          fetchCustomers();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tractor_work_entries' },
        () => {
          fetchWorkEntries();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser]);

  const fetchAllData = async () => {
    setLoadingData(true);
    await Promise.all([fetchCustomers(), fetchWorkEntries()]);
    setLoadingData(false);
  };

  const fetchCustomers = async () => {
    const { data, error } = await supabase
      .from('tractor_customers')
      .select('*')
      .order('name', { ascending: true });
    if (!error && data) setCustomers(data);
  };

  const fetchWorkEntries = async () => {
    const { data, error } = await supabase
      .from('tractor_work_entries')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) setWorkEntries(data);
  };

  // Login Handler
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!loginCode.trim()) {
      setLoginError('Kripya secret code dalein');
      return;
    }
    setAuthLoading(true);
    const { data, error } = await supabase
      .from('tractor_users')
      .select('*')
      .eq('username', loginUsername)
      .eq('secret_code', loginCode.trim())
      .single();

    setAuthLoading(false);
    if (error || !data) {
      setLoginError('Galat Username ya Secret Code!');
      return;
    }

    localStorage.setItem('tractor_kne_user', data.username);
    setCurrentUser(data.username);
    setLoginCode('');
  };

  const handleLogout = () => {
    localStorage.removeItem('tractor_kne_user');
    setCurrentUser('');
    setSelectedCustomer(null);
  };
    // Time Calculator Logic
  const calculatedDuration = useMemo(() => {
    const to24Minutes = (h, m, period) => {
      let hour = parseInt(h, 10) || 0;
      const min = parseInt(m, 10) || 0;
      if (period === 'PM' && hour !== 12) hour += 12;
      if (period === 'AM' && hour === 12) hour = 0;
      return hour * 60 + min;
    };

    const startTotal = to24Minutes(startHour, startMin, startPeriod);
    let endTotal = to24Minutes(endHour, endMin, endPeriod);

    // Handle overnight shift (e.g., 11:00 PM to 01:00 AM)
    if (endTotal < startTotal) {
      endTotal += 24 * 60;
    }

    const diffMins = endTotal - startTotal;
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;

    return { totalMinutes: diffMins, hours: hrs, minutes: mins };
  }, [startHour, startMin, startPeriod, endHour, endMin, endPeriod]);

  // Live Auto-Calculated Amount in Work Form
  const liveCalculatedAmount = useMemo(() => {
    const h = parseFloat(workHours) || 0;
    const m = parseFloat(workMinutes) || 0;
    const rate = parseFloat(hourlyRate) || 0;
    const total = (h + m / 60) * rate;
    return Math.round(total);
  }, [workHours, workMinutes, hourlyRate]);

  // Add Customer
  const handleAddCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) return;

    const { data, error } = await supabase
      .from('tractor_customers')
      .insert([
        {
          name: newCustName.trim(),
          village: newCustVillage.trim(),
          phone: newCustPhone.trim(),
          created_by: currentUser
        }
      ])
      .select()
      .single();

    if (!error && data) {
      setNewCustName('');
      setNewCustVillage('');
      setNewCustPhone('');
      setShowAddCustomerModal(false);
      fetchCustomers();
    }
  };

  // Reset Work Form
  const resetWorkForm = () => {
    setEditingEntryId(null);
    setWorkDate(getTodayISO());
    setHourlyRate('900');
    setWorkHours('');
    setWorkMinutes('');
    setDescription('');
    setPaymentStatus('Baaki');
  };

  // Transfer Calculated Time from Home to Customer Form
  const handleTransferTimeToCustomer = (customer) => {
    resetWorkForm();
    setWorkHours(String(calculatedDuration.hours));
    setWorkMinutes(String(calculatedDuration.minutes));
    setSelectedCustomer(customer);
    setShowSelectCustomerModal(false);
    setActiveTab('customers');
  };

  // Save or Update Work Entry
  const handleSaveWorkEntry = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const h = parseInt(workHours, 10) || 0;
    const m = parseInt(workMinutes, 10) || 0;
    if (h === 0 && m === 0) {
      alert('Kripya ghanta ya minute dalein');
      return;
    }

    setSubmittingWork(true);
    const payload = {
      customer_id: selectedCustomer.id,
      work_date: formatIndianDate(workDate),
      hours: h,
      minutes: m,
      rate_per_hour: parseFloat(hourlyRate) || 900,
      total_amount: liveCalculatedAmount,
      description: description.trim(),
      status: paymentStatus
    };

    if (editingEntryId) {
      // Double check ownership before update
      const target = workEntries.find((item) => item.id === editingEntryId);
      if (target && target.created_by === currentUser) {
        await supabase
          .from('tractor_work_entries')
          .update(payload)
          .eq('id', editingEntryId)
          .eq('created_by', currentUser);
      }
    } else {
      await supabase.from('tractor_work_entries').insert([
        {
          ...payload,
          created_by: currentUser
        }
      ]);
    }

    setSubmittingWork(false);
    resetWorkForm();
    fetchWorkEntries();
  };

  // Start Editing Own Entry
  const handleEditClick = (entry) => {
    if (entry.created_by !== currentUser) return;
    setEditingEntryId(entry.id);
    setWorkDate(toISODate(entry.work_date));
    setHourlyRate(String(entry.rate_per_hour));
    setWorkHours(String(entry.hours));
    setWorkMinutes(String(entry.minutes));
    setDescription(entry.description || '');
    setPaymentStatus(entry.status);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Delete Own Entry
  const handleDeleteClick = async (entry) => {
    if (entry.created_by !== currentUser) return;
    if (!window.confirm('Kya aap is entry ko delete karna chahte hain?')) return;

    await supabase
      .from('tractor_work_entries')
      .delete()
      .eq('id', entry.id)
      .eq('created_by', currentUser);

    fetchWorkEntries();
  };

  // Quick Toggle Paid / Baaki (Only for own entries)
  const handleQuickStatusToggle = async (entry) => {
    if (entry.created_by !== currentUser) return;
    const nextStatus = entry.status === 'Baaki' ? 'Paid' : 'Baaki';
    await supabase
      .from('tractor_work_entries')
      .update({ status: nextStatus })
      .eq('id', entry.id)
      .eq('created_by', currentUser);
    fetchWorkEntries();
  };

  // Computed Customer Balances
  const customerBalances = useMemo(() => {
    const map = {};
    workEntries.forEach((entry) => {
      if (!map[entry.customer_id]) {
        map[entry.customer_id] = { baaki: 0, paid: 0 };
      }
      if (entry.status === 'Baaki') {
        map[entry.customer_id].baaki += Number(entry.total_amount) || 0;
      } else {
        map[entry.customer_id].paid += Number(entry.total_amount) || 0;
      }
    });
    return map;
  }, [workEntries]);

  const filteredCustomers = useMemo(() => {
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.village && c.village.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [customers, searchQuery]);

  const selectedCustomerEntries = useMemo(() => {
    if (!selectedCustomer) return [];
    return workEntries.filter((e) => e.customer_id === selectedCustomer.id);
  }, [workEntries, selectedCustomer]);

  // --- SPLASH SCREEN ---
  if (showSplash) {
    return (
      <div className="fixed inset-0 bg-green-700 flex flex-col items-center justify-center text-white z-50">
        <div className="bg-white/15 p-5 rounded-3xl mb-4">
          <Tractor className="w-16 h-16 text-white" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-wide mb-6">Tractor Kne</h1>
        <div className="w-8 h-8 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
      </div>
    );
  }

  // --- LOGIN SCREEN ---
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-center px-5">
        <div className="bg-white rounded-3xl shadow-lg p-6 max-w-md w-full mx-auto border border-slate-200">
          <div className="flex flex-col items-center mb-6">
            <div className="bg-green-100 p-4 rounded-2xl text-green-700 mb-3">
              <Tractor className="w-10 h-10" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Tractor Kne</h1>
            <p className="text-sm text-slate-500 mt-1">Apna User aur Code dalein</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Select User
              </label>
              <select
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 bg-slate-50 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                <option value="User 1">User 1</option>
                <option value="User 2">User 2</option>
                <option value="User 3">User 3</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Secret Code
              </label>
              <input
                type="password"
                inputMode="numeric"
                placeholder="****"
                value={loginCode}
                onChange={(e) => setLoginCode(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 bg-slate-50 font-bold tracking-widest text-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              />
            </div>

            {loginError && (
              <p className="text-red-600 text-sm font-medium bg-red-50 p-2.5 rounded-lg">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-green-700 hover:bg-green-800 text-white font-bold py-3.5 rounded-xl shadow-md transition active:scale-98"
            >
              {authLoading ? 'Checking...' : 'Login Karein'}
            </button>
          </form>
        </div>
      </div>
    );
      }
    return (
    <div className="min-h-screen bg-slate-100 pb-24">
      {/* Top App Bar */}
      <header className="bg-green-700 text-white px-4 py-3.5 sticky top-0 z-30 shadow-md flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {selectedCustomer ? (
            <button
              onClick={() => {
                setSelectedCustomer(null);
                resetWorkForm();
              }}
              className="p-1.5 bg-white/15 rounded-xl active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <Tractor className="w-6 h-6" />
          )}
          <div>
            <h1 className="font-bold text-lg leading-tight">
              {selectedCustomer ? selectedCustomer.name : 'Tractor Kne'}
            </h1>
            <span className="text-xs text-green-100 font-medium">
              Logged in: {currentUser}
            </span>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-xl text-xs font-semibold"
        >
          <LogOut className="w-4 h-4" />
          <span>Switch</span>
        </button>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="p-4 max-w-lg mx-auto">
        {/* TAB 1: HOME (TIME CALCULATOR) */}
        {activeTab === 'home' && !selectedCustomer && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
              <div className="flex items-center gap-2 text-green-700 font-bold text-lg mb-4">
                <Clock className="w-5 h-5" />
                <h2>Tractor Time Calculator</h2>
              </div>

              {/* Starting Time */}
              <div className="mb-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Starting Time (Shuru)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                    className="p-3 rounded-xl border border-slate-300 bg-slate-50 font-bold text-center text-base"
                  >
                    {Array.from({ length: 12 }, (_, i) => {
                      const val = String(i + 1).padStart(2, '0');
                      return (
                        <option key={val} value={val}>
                          {val} Hr
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={startMin}
                    onChange={(e) => setStartMin(e.target.value)}
                    className="p-3 rounded-xl border border-slate-300 bg-slate-50 font-bold text-center text-base"
                  >
                    {Array.from({ length: 60 }, (_, i) => {
                      const val = String(i).padStart(2, '0');
                      return (
                        <option key={val} value={val}>
                          {val} Min
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={startPeriod}
                    onChange={(e) => setStartPeriod(e.target.value)}
                    className="p-3 rounded-xl border border-slate-300 bg-green-50 text-green-800 font-bold text-center text-base"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>

              {/* Ending Time */}
              <div className="mb-5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Ending Time (Band)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={endHour}
                    onChange={(e) => setEndHour(e.target.value)}
                    className="p-3 rounded-xl border border-slate-300 bg-slate-50 font-bold text-center text-base"
                  >
                    {Array.from({ length: 12 }, (_, i) => {
                      const val = String(i + 1).padStart(2, '0');
                      return (
                        <option key={val} value={val}>
                          {val} Hr
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={endMin}
                    onChange={(e) => setEndMin(e.target.value)}
                    className="p-3 rounded-xl border border-slate-300 bg-slate-50 font-bold text-center text-base"
                  >
                    {Array.from({ length: 60 }, (_, i) => {
                      const val = String(i).padStart(2, '0');
                      return (
                        <option key={val} value={val}>
                          {val} Min
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={endPeriod}
                    onChange={(e) => setEndPeriod(e.target.value)}
                    className="p-3 rounded-xl border border-slate-300 bg-green-50 text-green-800 font-bold text-center text-base"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>

              {/* Result Box */}
              <div className="bg-green-50 border border-green-200 rounded-2xl p-4 text-center mb-4">
                <p className="text-xs font-semibold text-green-700 uppercase">
                  Kul Kaam Ka Samay
                </p>
                <p className="text-2xl font-extrabold text-green-900 mt-1">
                  {calculatedDuration.hours} Ghanta {calculatedDuration.minutes} Minute
                </p>
                <p className="text-sm font-bold text-green-700 mt-1">
                  (Total: {calculatedDuration.totalMinutes} Minutes)
                </p>
              </div>

              <button
                onClick={() => setShowSelectCustomerModal(true)}
                className="w-full bg-green-700 hover:bg-green-800 text-white font-bold py-3.5 rounded-xl shadow flex items-center justify-center gap-2 active:scale-98"
              >
                <Plus className="w-5 h-5" />
                <span>Customer Mein Work Add Karein</span>
              </button>
            </div>

            {/* Quick Summary Card */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 font-semibold">Total Kisan Bhai</p>
                <p className="text-xl font-extrabold text-slate-800">{customers.length}</p>
              </div>
              <button
                onClick={() => setActiveTab('customers')}
                className="bg-slate-100 text-green-700 font-bold px-4 py-2 rounded-xl text-sm"
              >
                Khata Dekhein →
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOMERS LIST */}
        {activeTab === 'customers' && !selectedCustomer && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  placeholder="Kisan ka naam ya gaon khojein..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>
              <button
                onClick={() => setShowAddCustomerModal(true)}
                className="bg-green-700 text-white px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-1.5 shadow shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Kisan</span>
              </button>
            </div>

            {loadingData ? (
              <div className="flex justify-center py-10">
                <div className="w-7 h-7 border-4 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center border border-slate-200">
                <p className="text-slate-500 font-medium">Koi kisan nahi mila.</p>
                <button
                  onClick={() => setShowAddCustomerModal(true)}
                  className="mt-3 text-green-700 font-bold text-sm underline"
                >
                  + Naya Kisan Jodein
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredCustomers.map((cust) => {
                  const bal = customerBalances[cust.id] || { baaki: 0, paid: 0 };
                  return (
                    <div
                      key={cust.id}
                      onClick={() => {
                        resetWorkForm();
                        setSelectedCustomer(cust);
                      }}
                      className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between active:bg-slate-50 cursor-pointer"
                    >
                      <div className="pr-3">
                        <h3 className="font-bold text-slate-900 text-base leading-snug">
                          {cust.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                          {cust.village && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              {cust.village}
                            </span>
                          )}
                          {cust.phone && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" />
                              {cust.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[11px] font-bold uppercase text-slate-400 block">
                          Baaki
                        </span>
                        <span
                          className={`text-base font-extrabold ${
                            bal.baaki > 0 ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          ₹{bal.baaki}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CUSTOMER DETAIL & ADD WORK FORM */}
        {selectedCustomer && (
          <div className="space-y-5">
            {/* Customer Summary Header */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex justify-between items-center">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedCustomer.village || 'Kisan Khata'}
                </p>
                <p className="text-sm font-bold text-green-700 mt-0.5">
                  Total Jama: ₹{customerBalances[selectedCustomer.id]?.paid || 0}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Kul Baaki</p>
                <p className="text-xl font-extrabold text-red-600">
                  ₹{customerBalances[selectedCustomer.id]?.baaki || 0}
                </p>
              </div>
            </div>

            {/* Add / Edit Work Form */}
            <form
              onSubmit={handleSaveWorkEntry}
              className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3.5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h2 className="font-bold text-slate-800 text-base">
                  {editingEntryId ? 'Work Entry Edit Karein' : 'Add Work (Naya Kaam)'}
                </h2>
                {editingEntryId && (
                  <button
                    type="button"
                    onClick={resetWorkForm}
                    className="text-xs text-red-600 font-bold"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {/* Auto-filled Customer Name */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Kisan ka Naam
                </label>
                <input
                  type="text"
                  value={selectedCustomer.name}
                  readOnly
                  className="w-full p-3 rounded-xl bg-slate-100 border border-slate-200 font-bold text-slate-700"
                />
              </div>

              {/* Indian Calendar Date & Hourly Rate */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Date ({formatIndianDate(workDate)})
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={workDate}
                      onChange={(e) => setWorkDate(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    1 Ghanta Rate (₹)
                  </label>
                  <input
                    type="number"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    placeholder="900"
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold"
                  />
                </div>
              </div>

              {/* Work Hours & Minutes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Kitna Ghanta (Hours)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={workHours}
                    onChange={(e) => setWorkHours(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 font-bold text-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Kitna Minute (Minutes)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    placeholder="15"
                    value={workMinutes}
                    onChange={(e) => setWorkMinutes(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 font-bold text-base"
                  />
                </div>
              </div>

              {/* Auto Calculated Payment Display */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900">
                  Total Payment (Auto):
                </span>
                <span className="text-xl font-extrabold text-amber-900">
                  ₹{liveCalculatedAmount}
                </span>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Description (Kaam ka vivran)
                </label>
                <textarea
                  rows="2"
                  placeholder="Jaise: Zerovator gehu buwai, 2 bigha, ya diesel detail..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 text-sm"
                ></textarea>
              </div>

              {/* Paid / Baaki Toggle Buttons */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Payment Status
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentStatus('Paid')}
                    className={`py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 border-2 transition ${
                      paymentStatus === 'Paid'
                        ? 'bg-green-600 border-green-600 text-white shadow'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Paid (Jama)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentStatus('Baaki')}
                    className={`py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 border-2 transition ${
                      paymentStatus === 'Baaki'
                        ? 'bg-red-600 border-red-600 text-white shadow'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4" />
                    <span>Baaki</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingWork}
                className="w-full bg-green-700 hover:bg-green-800 text-white font-bold py-3.5 rounded-xl shadow-md"
              >
                {submittingWork
                  ? 'Saving...'
                  : editingEntryId
                  ? 'Update Entry'
                  : 'Save Work Entry'}
              </button>
            </form>

            {/* Work History List */}
            <div className="space-y-3">
              <h3 className="font-bold text-slate-800 text-sm px-1">
                Kaam ka Pura Record ({selectedCustomerEntries.length})
              </h3>

              {selectedCustomerEntries.length === 0 ? (
                <p className="text-center text-slate-500 text-sm bg-white p-6 rounded-2xl border border-slate-200">
                  Abhi tak koi kaam darj nahi hai.
                </p>
              ) : (
                selectedCustomerEntries.map((entry) => {                  const isOwner = entry.created_by === currentUser;
                  return (
                    <div
                      key={entry.id}
                      className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-2"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {entry.work_date}
                            </span>
                            <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-semibold">
                              By {entry.created_by}
                            </span>
                          </div>
                          <p className="font-bold text-slate-900 text-sm mt-1">
                            {entry.hours} Hr {entry.minutes} Min × ₹{entry.rate_per_hour}/hr
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-lg font-extrabold text-slate-900">
                            ₹{entry.total_amount}
                          </p>
                          <button
                            type="button"
                            disabled={!isOwner}
                            onClick={() => handleQuickStatusToggle(entry)}
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full mt-0.5 ${
                              entry.status === 'Paid'
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            } ${!isOwner ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
                          >
                            {entry.status}
                          </button>
                        </div>
                      </div>

                      {entry.description && (
                        <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl leading-relaxed">
                          {entry.description}
                        </p>
                      )}

                      {/* STRICT OWNERSHIP CONTROLS: Only creator sees Edit & Delete */}
                      {isOwner && (
                        <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
                          <button
                            onClick={() => handleEditClick(entry)}
                            className="flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => handleDeleteClick(entry)}
                            className="flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 px-3 py-1.5 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* BOTTOM NAVIGATION */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 grid grid-cols-2 py-2 z-30 shadow-lg">
        <button
          onClick={() => {
            setSelectedCustomer(null);
            setActiveTab('home');
          }}
          className={`flex flex-col items-center justify-center py-1 ${
            activeTab === 'home' && !selectedCustomer
              ? 'text-green-700 font-bold'
              : 'text-slate-500 font-medium'
          }`}
        >
          <Calculator className="w-5 h-5 mb-0.5" />
          <span className="text-xs">Home Calculator</span>
        </button>

        <button
          onClick={() => {
            setSelectedCustomer(null);
            setActiveTab('customers');
          }}
          className={`flex flex-col items-center justify-center py-1 ${
            activeTab === 'customers' || selectedCustomer
              ? 'text-green-700 font-bold'
              : 'text-slate-500 font-medium'
          }`}
        >
          <Users className="w-5 h-5 mb-0.5" />
          <span className="text-xs">Customers</span>
        </button>
      </nav>

      {/* MODAL: ADD NEW KISAN */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg text-slate-900">Naya Kisan Jodein</h3>
              <button onClick={() => setShowAddCustomerModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Kisan ka Pura Naam *"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm font-semibold"
              />
              <input
                type="text"
                placeholder="Gaon ka Naam (Jaise: Barijan)"
                value={newCustVillage}
                onChange={(e) => setNewCustVillage(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="tel"
                placeholder="Mobile Number (Optional)"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full bg-green-700 text-white font-bold py-3 rounded-xl"
              >
                Save Kisan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SELECT CUSTOMER FOR CALCULATED TIME */}
      {showSelectCustomerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base text-slate-900">
                Kis Kisan ke Khate mein Jodein?
              </h3>
              <button onClick={() => setShowSelectCustomerModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-2 flex-1">
              {customers.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4">
                  Pehle Customers tab mein jakar kisan ka naam jodein.
                </p>
              ) : (
                customers.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => handleTransferTimeToCustomer(c)}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 hover:bg-green-50 flex justify-between items-center"
                  >
                    <span className="font-bold text-sm text-slate-800">{c.name}</span>
                    <span className="text-xs text-slate-500">{c.village}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EXIT CONFIRMATION */}
      {showExitConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-5 w-full max-w-xs text-center space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Exit App?</h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to exit Tractor Kne?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="py-2.5 rounded-xl bg-slate-100 font-bold text-slate-700 text-sm"
              >
                No
              </button>
              <button
                onClick={() => {
                  setShowExitConfirm(false);
                  if (window.Capacitor?.Plugins?.App) {
                    window.Capacitor.Plugins.App.exitApp();
                  }
                }}
                className="py-2.5 rounded-xl bg-red-600 font-bold text-white text-sm"
              >
                Yes, Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
            }
          
                  
      
