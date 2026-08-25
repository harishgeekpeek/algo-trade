import React, { useState } from 'react';
import {
  exportAccountJSON,
  exportLedgerCSV,
  saveAccount
} from '../services/accountService';
import { useAuth } from '../context/AuthContext';
import {
  User,
  X,
  Coins,
  Download,
  Upload,
  FileSpreadsheet,
  PlusCircle,
  ShieldCheck,
  History,
  Check,
  Edit2,
  LogOut,
  Mail,
} from 'lucide-react';

export default function AccountLedgerModal({ isOpen, onClose, account, setAccount }) {
  const { user, logout } = useAuth();
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(account?.username || 'Trader Harish');
  const [topUpSuccess, setTopUpSuccess] = useState(false);

  if (!isOpen || !account) return null;

  const handleSaveName = () => {
    if (nameInput.trim()) {
      const updated = { ...account, username: nameInput.trim() };
      setAccount(updated);
      saveAccount(updated);
      setIsEditingName(false);
    }
  };

  const handleTopUpTokens = (amount) => {
    const newBalance = account.tokenBalance + amount;
    const newEntry = {
      id: `TX-${Date.now().toString().slice(-6)}`,
      timestamp: new Date().toLocaleString('en-IN'),
      type: 'TOKEN_TOPUP',
      description: `Added +${amount.toLocaleString()} Virtual Demo Tokens`,
      amount,
      balanceAfter: Number(newBalance.toFixed(2)),
    };

    const updated = {
      ...account,
      tokenBalance: Number(newBalance.toFixed(2)),
      ledger: [newEntry, ...account.ledger],
    };

    setAccount(updated);
    saveAccount(updated);
    setTopUpSuccess(true);
    setTimeout(() => setTopUpSuccess(false), 2000);
  };

  const handleImportJSON = (e) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], 'UTF-8');
      fileReader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target.result);
          if (parsed && parsed.tokenBalance !== undefined) {
            setAccount(parsed);
            saveAccount(parsed);
            alert('Account and Token Ledger restored successfully! 🎉');
          } else {
            alert('Invalid backup JSON file format.');
          }
        } catch (err) {
          alert('Error parsing backup file.');
        }
      };
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="glass-panel w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-700 shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800 bg-gray-900/90">
          <div className="flex items-center gap-2">
            <User className="text-orange-400" size={20} />
            <h2 className="font-bold text-white text-base">Account Profile & Virtual Token Ledger</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">

          {/* Account Profile Card */}
          <div className="p-4 bg-gradient-to-r from-gray-900 via-gray-900/90 to-gray-800 rounded-xl border border-gray-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400">
                <Coins size={28} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  {isEditingName ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="bg-gray-800 text-white text-sm font-bold px-2 py-1 rounded border border-gray-700 focus:outline-none"
                      />
                      <button onClick={handleSaveName} className="p-1 text-emerald-400 hover:text-white">
                        <Check size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-base text-white">{account.username}</h3>
                      <button onClick={() => setIsEditingName(true)} className="text-gray-400 hover:text-white">
                        <Edit2 size={13} />
                      </button>
                    </div>
                  )}
                  <span className="badge badge-blue">{account.accountId}</span>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  {user?.email ? `${user.email} • ` : ''}Member Since: {account.createdAt} • Paper Wallet
                </p>
              </div>
            </div>

            {/* Token Balance */}
            <div className="text-right">
              <span className="text-[11px] text-gray-400 uppercase block font-semibold">Total Balance</span>
              <span className="text-2xl font-black text-emerald-400 font-mono">
                ₹{account.tokenBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} <span className="text-xs text-emerald-500"></span>
              </span>
            </div>
          </div>

          {/* Quick Actions Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              onClick={() => handleTopUpTokens(50000)}
              className="p-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <PlusCircle size={15} />
              <span>+50k Tokens</span>
            </button>

            <button
              onClick={() => exportAccountJSON(account)}
              className="p-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Download size={15} />
              <span>Backup JSON</span>
            </button>

            <button
              onClick={() => exportLedgerCSV(account)}
              className="p-2 bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <FileSpreadsheet size={15} />
              <span>Export CSV</span>
            </button>

            <label className="p-2 bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 border border-orange-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
              <Upload size={15} />
              <span>Restore</span>
              <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
            </label>

            <button
              onClick={async () => {
                await logout();
                onClose();
              }}
              className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              title="End active session"
            >
              <LogOut size={15} />
              <span>Log Out</span>
            </button>
          </div>

          {topUpSuccess && (
            <div className="p-2 bg-emerald-500/20 border border-emerald-500/40 rounded-lg text-xs text-emerald-400 text-center font-bold">
              ✓ Virtual Tokens Refilled Successfully!
            </div>
          )}

          {/* Full Transaction Ledger Table */}
          <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800">
            <h4 className="text-xs font-bold text-gray-300 mb-2 flex items-center gap-1.5">
              <History size={14} className="text-orange-400" />
              Complete Token Transaction Ledger ({account.ledger.length} Entries)
            </h4>

            <div className="max-h-60 overflow-y-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-gray-800 text-[10px] text-gray-400 font-sans uppercase">
                    <th className="py-2 px-2">TX ID</th>
                    <th className="py-2 px-2">Timestamp</th>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2">Amount</th>
                    <th className="py-2 px-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {account.ledger.map((tx) => (
                    <tr key={tx.id} className="border-b border-gray-800/60 hover:bg-gray-800/40">
                      <td className="py-2 px-2 text-gray-400">{tx.id}</td>
                      <td className="py-2 px-2 text-gray-400 text-[11px] font-sans">{tx.timestamp}</td>
                      <td className="py-2 px-2">
                        <span className={`badge ${tx.amount >= 0 ? 'badge-green' : 'badge-red'}`}>
                          {tx.type}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-gray-300 font-sans text-[11px]">{tx.description}</td>
                      <td className={`py-2 px-2 font-bold ${tx.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {tx.amount >= 0 ? '+' : ''}{tx.amount.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-white">
                        {tx.balanceAfter.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-800 bg-gray-900/90 text-right">
          <button onClick={onClose} className="btn-secondary text-xs">
            Close Modal
          </button>
        </div>

      </div>
    </div>
  );
}
