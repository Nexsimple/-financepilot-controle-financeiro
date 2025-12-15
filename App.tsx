import React, { useState, useEffect, useMemo } from 'react';
import { FinancialState, Transaction, TransactionType, Budget, Wallet as WalletType, WalletType as EnumWalletType, Investment, Goal, ViewMode, Notification } from './types';
import { Dashboard } from './components/Dashboard';
import { Transactions } from './components/Transactions';
import { Wallets } from './components/Wallets';
import { Investments } from './components/Investments';
import { Budgets } from './components/Budgets';
import { Goals } from './components/Goals';
import { Reports } from './components/Reports';
import { Projections } from './components/Projections';
import { Notifications } from './components/Notifications';
import { AIAssistant } from './components/AIAssistant';
import { geminiService } from './services/geminiService';
import { storageService } from './services/storageService';
import { marketService, MarketRates } from './services/marketService';
import { bankIntegrationService } from './services/bankIntegrationService';
import { LayoutDashboard, Wallet, CreditCard, PieChart, Sparkles, Menu, Bell, Target, Trophy, FileText, BarChart3, RefreshCw, Briefcase, User, Layers, TrendingUp, Activity, LogOut, Settings, HelpCircle, Building2, Download, ChevronUp, FileJson } from 'lucide-react';

type Tab = 'dashboard' | 'transactions' | 'wallets' | 'investments' | 'projections' | 'budgets' | 'goals' | 'reports';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [data, setData] = useState<FinancialState>(storageService.loadData());
  const [viewMode, setViewMode] = useState<ViewMode>('ALL');
  const [isAIHomeOpen, setIsAIHomeOpen] = useState(false);
  const [quickInsight, setQuickInsight] = useState<string>('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [rates, setRates] = useState<MarketRates | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Persistence
  useEffect(() => {
    storageService.saveData(data);
  }, [data]);

  // Load quick insight once
  useEffect(() => {
    if (!quickInsight) {
      geminiService.generateQuickInsight(data).then(setQuickInsight);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); 

  // Market Rates Loop
  useEffect(() => {
    const fetchRates = async () => {
      const newRates = await marketService.getRates();
      setRates(newRates);
    };
    fetchRates();
    const interval = setInterval(fetchRates, 30000);
    return () => clearInterval(interval);
  }, []);

  // Recurring Transactions Logic (Auto-Generate)
  useEffect(() => {
    const processRecurring = () => {
      const today = new Date();
      const currentMonthStr = today.toISOString().slice(0, 7); // YYYY-MM
      
      const recurringTemplates = data.transactions.filter(t => t.isRecurring);
      const newTransactions: Transaction[] = [];
      let addedCount = 0;

      recurringTemplates.forEach(template => {
        const executedThisMonth = data.transactions.some(t => 
          t.date.startsWith(currentMonthStr) && 
          t.category === template.category && 
          t.amount === template.amount &&
          t.notes === template.notes
        );

        if (!executedThisMonth && template.date < currentMonthStr) {
           const templateDate = new Date(template.date);
           const day = templateDate.getDate();
           const newDate = new Date(today.getFullYear(), today.getMonth(), day);
           
           newTransactions.push({
             ...template,
             id: Math.random().toString(36).substr(2, 9),
             date: newDate.toISOString(),
             isRecurring: true 
           });
           addedCount++;
        }
      });

      if (addedCount > 0) {
        setData(prev => {
           const updatedWallets = prev.wallets.map(w => {
             const walletTxs = newTransactions.filter(t => t.walletId === w.id);
             if (walletTxs.length === 0) return w;
             const balanceChange = walletTxs.reduce((acc, t) => {
               // Note: This auto-logic assumes recurring transactions match wallet currency for simplicity
               return t.type === TransactionType.INCOME ? acc + t.amount : acc - t.amount;
             }, 0);
             return { ...w, balance: w.balance + balanceChange };
           });
           
           return {
             ...prev,
             transactions: [...prev.transactions, ...newTransactions],
             wallets: updatedWallets
           };
        });
        
        setNotifications(prev => [...prev, {
          id: `recur-${Date.now()}`,
          type: 'INFO',
          message: `${addedCount} transações recorrentes processadas automaticamente.`,
          timestamp: Date.now()
        }]);
      }
    };

    if (data.transactions.length > 0) {
      processRecurring();
    }
  }, []); 

  // Alerts Logic
  useEffect(() => {
    const newNotes: Notification[] = [];
    data.budgets.forEach(b => {
      if (b.spent > b.limit) {
         newNotes.push({ id: `budget-${b.id}`, type: 'WARNING', message: `Alerta: Orçamento ${b.category} excedido!`, timestamp: Date.now() });
      }
    });
    if (newNotes.length > 0 && notifications.length === 0) {
         setNotifications(prev => [...prev, ...newNotes]);
    }
  }, [data.budgets, data.goals]);

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const handleGlobalSync = async () => {
    setIsSyncing(true);
    const automatedWallets = data.wallets.filter(w => w.isAutomated);
    for (const wallet of automatedWallets) {
      try {
        const { newBalance, newTransactions } = await bankIntegrationService.syncWallet(wallet);
        setData(prev => {
          const updatedWallets = prev.wallets.map(w => w.id === wallet.id ? { ...w, balance: newBalance, lastSync: new Date().toISOString() } : w);
          const updatedTxs = [...prev.transactions, ...newTransactions].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          return { ...prev, wallets: updatedWallets, transactions: updatedTxs };
        });
      } catch (e) { console.error(e); }
    }
    setIsSyncing(false);
  };

  // Export Handlers
  const handleExportCSV = () => {
    const headers = ['Data', 'Tipo', 'Categoria', 'Valor', 'Moeda', 'Carteira', 'Notas'];
    const rows = data.transactions.map(t => [
      new Date(t.date).toLocaleDateString('pt-BR'),
      t.type,
      t.category,
      t.amount.toString().replace('.', ','),
      t.currency || 'BRL',
      data.wallets.find(w => w.id === t.walletId)?.name || 'N/A',
      `"${(t.notes || '').replace(/"/g, '""')}"`
    ]);
    
    // Add BOM for Excel compatibility with UTF-8
    const csvContent = "\uFEFF" + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `financepilot_relatorio_${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
    setIsExportOpen(false);
  };

  const handleExportJSON = () => {
     const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
     const url = URL.createObjectURL(blob);
     const link = document.createElement("a");
     link.href = url;
     link.download = `financepilot_backup_${new Date().toISOString().slice(0,10)}.json`;
     link.click();
     setIsExportOpen(false);
  };

  const filteredData = useMemo(() => {
    if (viewMode === 'ALL') return data;
    
    const filteredWallets = data.wallets.filter(w => {
      if (viewMode === 'PERSONAL') return w.type === EnumWalletType.PERSONAL || w.type === EnumWalletType.PROJECT || w.type === EnumWalletType.INVESTMENT;
      if (viewMode === 'BUSINESS') return w.type === EnumWalletType.BUSINESS && w.id !== '4'; 
      if (viewMode === 'BUSINESS2') return w.id === '4';
      return true;
    });

    const walletIds = filteredWallets.map(w => w.id);
    const filteredTxs = data.transactions.filter(t => walletIds.includes(t.walletId));
    return { ...data, wallets: filteredWallets, transactions: filteredTxs };
  }, [data, viewMode]);

  // Helper for Currency Conversion
  const convertAmount = (amount: number, from: string, to: string) => {
    if (from === to) return amount;
    if (!rates) return amount; // Fallback to 1:1 if no rates
    
    // Convert to BRL first
    let inBRL = amount;
    if (from === 'USD') inBRL = amount * rates.USD;
    else if (from === 'BTC') inBRL = amount * rates.BTC;
    
    // Convert from BRL to target
    if (to === 'BRL') return inBRL;
    if (to === 'USD') return inBRL / rates.USD;
    if (to === 'BTC') return inBRL / rates.BTC;
    
    return amount;
  };

  // Data Handlers
  const handleAddTransaction = (newTx: Omit<Transaction, 'id'>) => {
    const transaction: Transaction = { ...newTx, id: Math.random().toString(36).substr(2, 9) };
    setData(prev => {
      const updatedWallets = prev.wallets.map(w => {
        if (w.id === transaction.walletId) {
          const txCurrency = transaction.currency || 'BRL';
          const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
          const adjustedAmount = convertAmount(transaction.amount, txCurrency, walletCurrency);
          
          return { ...w, balance: transaction.type === TransactionType.INCOME ? w.balance + adjustedAmount : w.balance - adjustedAmount };
        }
        if (transaction.type === TransactionType.TRANSFER && w.id === transaction.toWalletId) {
          const txCurrency = transaction.currency || 'BRL';
          const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
          const adjustedAmount = convertAmount(transaction.amount, txCurrency, walletCurrency);

          return { ...w, balance: w.balance + adjustedAmount };
        }
        return w;
      });
      return { ...prev, transactions: [transaction, ...prev.transactions], wallets: updatedWallets };
    });
  };

  const handleUpdateTransaction = (updatedTx: Transaction) => {
    setData(prev => {
      const oldTx = prev.transactions.find(t => t.id === updatedTx.id);
      if (!oldTx) return prev;

      // 1. Revert oldTx from wallets
      let walletsAfterRevert = prev.wallets.map(w => {
         if (w.id === oldTx.walletId) {
            const txCurrency = oldTx.currency || 'BRL';
            const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
            const adjustedAmount = convertAmount(oldTx.amount, txCurrency, walletCurrency);
            return { ...w, balance: oldTx.type === TransactionType.INCOME ? w.balance - adjustedAmount : w.balance + adjustedAmount };
         }
         if (oldTx.type === TransactionType.TRANSFER && w.id === oldTx.toWalletId) {
            const txCurrency = oldTx.currency || 'BRL';
            const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
            const adjustedAmount = convertAmount(oldTx.amount, txCurrency, walletCurrency);
            return { ...w, balance: w.balance - adjustedAmount }; // Revert transfer income
         }
         return w;
      });

      // 2. Apply updatedTx to wallets (walletsAfterRevert)
      const finalWallets = walletsAfterRevert.map(w => {
        if (w.id === updatedTx.walletId) {
          const txCurrency = updatedTx.currency || 'BRL';
          const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
          const adjustedAmount = convertAmount(updatedTx.amount, txCurrency, walletCurrency);
          return { ...w, balance: updatedTx.type === TransactionType.INCOME ? w.balance + adjustedAmount : w.balance - adjustedAmount };
        }
        if (updatedTx.type === TransactionType.TRANSFER && w.id === updatedTx.toWalletId) {
          const txCurrency = updatedTx.currency || 'BRL';
          const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
          const adjustedAmount = convertAmount(updatedTx.amount, txCurrency, walletCurrency);
          return { ...w, balance: w.balance + adjustedAmount };
        }
        return w;
      });

      // 3. Update transactions array
      const updatedTransactions = prev.transactions.map(t => t.id === updatedTx.id ? updatedTx : t);

      return { ...prev, wallets: finalWallets, transactions: updatedTransactions };
    });
  };

  const handleDeleteTransaction = (id: string) => {
    setData(prev => {
      const tx = prev.transactions.find(t => t.id === id);
      if (!tx) return prev;
      const updatedWallets = prev.wallets.map(w => {
        if (w.id === tx.walletId) {
           const txCurrency = tx.currency || 'BRL';
           const walletCurrency = w.currency === 'R$' ? 'BRL' : w.currency;
           const adjustedAmount = convertAmount(tx.amount, txCurrency, walletCurrency);
           
           return { ...w, balance: tx.type === TransactionType.INCOME ? w.balance - adjustedAmount : w.balance + adjustedAmount };
        }
        return w;
      });
      return { ...prev, wallets: updatedWallets, transactions: prev.transactions.filter(t => t.id !== id) };
    });
  };

  const handleAddWallet = (newWallet: WalletType, initialTransactions: Transaction[] = []) => {
    setData(prev => ({
      ...prev,
      wallets: [...prev.wallets, newWallet],
      transactions: [...prev.transactions, ...initialTransactions]
    }));
  };

  // Generic handlers
  const genericAdd = (key: keyof FinancialState, item: any) => setData(p => ({ ...p, [key]: [...p[key], { ...item, id: Math.random().toString(36).substr(2, 9) }] }));
  const genericDelete = (key: keyof FinancialState, id: string) => setData(p => ({ ...p, [key]: (p[key] as any[]).filter(i => i.id !== id) }));
  const genericUpdate = (key: keyof FinancialState, item: any) => setData(p => ({ ...p, [key]: (p[key] as any[]).map(i => i.id === item.id ? item : i) }));

  const NavItem = ({ tab, icon: Icon, label }: { tab: Tab, icon: any, label: string }) => (
    <button
      onClick={() => { setActiveTab(tab); setIsMobileMenuOpen(false); }}
      className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg transition-all duration-300 font-tech uppercase tracking-wide text-sm ${
        activeTab === tab 
          ? 'bg-neon/10 text-neon border border-neon/50 shadow-[0_0_15px_rgba(0,255,157,0.15)]' 
          : 'text-zinc-500 hover:bg-zinc-900 hover:text-white'
      }`}
    >
      <Icon size={18} />
      <span className="font-medium">{label}</span>
    </button>
  );

  return (
    <div className="flex h-screen bg-[#050505] text-slate-200 font-sans overflow-hidden selection:bg-neon selection:text-black">
      
      <Notifications notifications={notifications} onRemove={removeNotification} />

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-[#0B0D0E] border-r border-zinc-900 h-full p-4 z-10 relative overflow-hidden">
        {/* Decorative Grid Background */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none"></div>

        <div className="flex items-center gap-3 px-4 py-6 mb-4 relative z-10">
          <div className="w-10 h-10 border border-neon/50 rounded-lg flex items-center justify-center text-neon shadow-[0_0_10px_rgba(0,255,157,0.2)] bg-neon/5">
            <Activity size={24} />
          </div>
          <div className="flex flex-col">
            <span className="font-tech font-bold text-lg tracking-wider text-white">FINANCE</span>
            <span className="font-tech text-xs text-neon tracking-[0.3em]">PILOT</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 relative z-10">
          <NavItem tab="dashboard" icon={LayoutDashboard} label="Dashboard" />
          <NavItem tab="reports" icon={BarChart3} label="Relatórios" />
          <NavItem tab="transactions" icon={CreditCard} label="Transações" />
          <NavItem tab="budgets" icon={Target} label="Orçamentos" />
          <NavItem tab="goals" icon={Trophy} label="Metas" />
          <NavItem tab="wallets" icon={Wallet} label="Carteiras" />
          <NavItem tab="investments" icon={PieChart} label="Investimentos" />
          <NavItem tab="projections" icon={TrendingUp} label="Projeções" />
        </nav>

        <div className="mt-auto relative z-10">
           {/* Export Dropdown */}
           {isExportOpen && (
              <div className="absolute bottom-full left-0 w-full mb-2 bg-[#18181b] border border-zinc-800 rounded-lg shadow-xl overflow-hidden animate-in slide-in-from-bottom-2 duration-200 z-50">
                  <button onClick={handleExportCSV} className="w-full text-left px-4 py-3 text-xs font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center gap-3 transition-colors">
                      <FileText size={16} className="text-emerald-500"/> Exportar CSV (Excel)
                  </button>
                  <button onClick={handleExportJSON} className="w-full text-left px-4 py-3 text-xs font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center gap-3 transition-colors border-t border-zinc-800">
                      <FileJson size={16} className="text-blue-500"/> Exportar JSON (Backup)
                  </button>
              </div>
           )}

           <button
              onClick={() => setIsExportOpen(!isExportOpen)}
              className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg transition-all duration-200 ${isExportOpen ? 'bg-zinc-900 text-white border border-zinc-800' : 'text-zinc-500 hover:text-white'}`}
            >
              <Download size={18} />
              <span className="font-medium text-sm">Exportar Dados</span>
              <ChevronUp size={14} className={`ml-auto transition-transform duration-200 ${isExportOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* UPDATED: Branding Box replacing AI Info */}
            <div 
              onClick={() => setIsAIHomeOpen(true)} 
              className="mt-4 p-4 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:border-neon/50 transition-all cursor-pointer group relative overflow-hidden flex items-center justify-center"
            >
               <div className="absolute top-0 right-0 p-2 opacity-20 group-hover:opacity-50 transition-opacity text-neon">
                  <Sparkles size={24} />
               </div>
               <span className="font-tech font-bold text-white text-center text-sm relative z-10">ATom's Sistemas Inteligentes</span>
            </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        
        {/* Mobile Header */}
        <header className="md:hidden bg-[#0B0D0E] border-b border-zinc-900 p-4 flex justify-between items-center z-20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 border border-neon rounded flex items-center justify-center text-neon">
              <span className="font-bold text-xs">FP</span>
            </div>
            <span className="font-tech font-bold text-white tracking-wide">FINANCE PILOT</span>
          </div>
          <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="p-2 text-zinc-400">
            <Menu size={24} />
          </button>
        </header>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div className="absolute inset-0 bg-[#050505]/95 backdrop-blur-xl z-30 flex flex-col p-6 pt-24 animate-in fade-in duration-200 md:hidden">
            <nav className="space-y-2">
              <NavItem tab="dashboard" icon={LayoutDashboard} label="Dashboard" />
              <NavItem tab="reports" icon={BarChart3} label="Relatórios" />
              <NavItem tab="transactions" icon={CreditCard} label="Transações" />
              <NavItem tab="wallets" icon={Wallet} label="Carteiras" />
              <NavItem tab="projections" icon={TrendingUp} label="Projeções" />
              <button onClick={() => setIsMobileMenuOpen(false)} className="mt-8 text-zinc-500 w-full text-center py-4">Fechar Menu</button>
            </nav>
          </div>
        )}

        {/* Top Bar (Desktop) */}
        <div className="hidden md:flex justify-between items-center p-6 pb-2">
          <div className="flex items-center gap-6">
            <div>
                <h2 className="font-tech text-2xl font-bold text-white uppercase tracking-wide">
                {activeTab === 'dashboard' ? 'Centro de Comando' : activeTab}
                </h2>
                <div className="flex items-center gap-2 text-xs text-zinc-500 mt-1">
                    <span className="w-2 h-2 rounded-full bg-neon"></span>
                    {viewMode === 'ALL' ? 'VISÃO TOTAL DO SISTEMA' : viewMode === 'PERSONAL' ? 'MÓDULO PESSOAL' : viewMode === 'BUSINESS' ? 'MÓDULO EMPRESARIAL 1' : 'MÓDULO EMPRESARIAL 2'}
                </div>
            </div>
            
            {/* Context Switcher - Updated with Business 2 */}
            <div className="flex bg-[#0E0E10] border border-zinc-800 p-1 rounded-lg">
                {[
                    { id: 'ALL', label: 'GLOBAL', icon: Layers },
                    { id: 'PERSONAL', label: 'PESSOAL', icon: User },
                    { id: 'BUSINESS', label: 'EMPRESA', icon: Briefcase },
                    { id: 'BUSINESS2', label: 'EMPRESA 2', icon: Building2 }
                ].map(mode => (
                    <button 
                        key={mode.id}
                        onClick={() => setViewMode(mode.id as ViewMode)} 
                        className={`px-3 py-1.5 rounded text-[10px] font-bold tracking-widest flex items-center gap-2 transition-all ${viewMode === mode.id ? 'bg-zinc-800 text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-400'}`}
                    >
                        <mode.icon size={12} /> {mode.label}
                    </button>
                ))}
            </div>
          </div>

          <div className="flex items-center gap-4">
             <button 
                onClick={handleGlobalSync}
                disabled={isSyncing}
                className="p-2 text-zinc-500 hover:text-neon hover:bg-neon/10 rounded-full transition-colors disabled:animate-spin"
             >
                <RefreshCw size={20} />
             </button>

             {/* Market Ticker */}
             {rates && (
               <div className="hidden lg:flex items-center gap-4 bg-[#0E0E10] border border-zinc-800 px-4 py-2 rounded-full text-xs font-mono shadow-sm">
                 <span className="flex items-center gap-2">
                   <span className="text-emerald-500 font-bold">USD</span> 
                   <span className="text-zinc-300">R$ {rates.USD.toFixed(2)}</span>
                 </span>
                 <span className="text-zinc-700">|</span>
                 <span className="flex items-center gap-2">
                   <span className="text-orange-500 font-bold">BTC</span> 
                   <span className="text-zinc-300">R$ {rates.BTC.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</span>
                 </span>
               </div>
             )}
             
             <button className="p-2 text-zinc-500 hover:text-white relative">
               <Bell size={20} />
               {notifications.length > 0 && (
                   <span className="absolute top-2 right-2 w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse shadow-[0_0_8px_red]"></span>
               )}
             </button>
             
             {/* Profile Menu */}
             <div className="relative">
                <div 
                   onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                   className="w-9 h-9 bg-zinc-800 rounded-full border border-zinc-700 overflow-hidden opacity-80 hover:opacity-100 hover:border-neon transition-all cursor-pointer"
                >
                   <img src="https://picsum.photos/100/100" alt="Profile" className="w-full h-full object-cover grayscale" />
                </div>
                
                {isProfileMenuOpen && (
                   <div className="absolute right-0 top-12 w-48 bg-[#0E0E10] border border-zinc-800 rounded-lg shadow-xl py-1 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="px-4 py-2 border-b border-zinc-800">
                         <p className="text-sm font-bold text-white">Administrador</p>
                         <p className="text-[10px] text-zinc-500">admin@financepilot.com</p>
                      </div>
                      <button className="w-full text-left px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900 flex items-center gap-2">
                         <User size={14} /> Meu Perfil
                      </button>
                      <button className="w-full text-left px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900 flex items-center gap-2">
                         <Settings size={14} /> Configurações
                      </button>
                      <button className="w-full text-left px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900 flex items-center gap-2">
                         <HelpCircle size={14} /> Ajuda & Suporte
                      </button>
                      <div className="border-t border-zinc-800 mt-1">
                         <button className="w-full text-left px-4 py-2 text-xs font-medium text-red-500 hover:bg-zinc-900 flex items-center gap-2">
                            <LogOut size={14} /> Sair do Sistema
                         </button>
                      </div>
                   </div>
                )}
             </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-0 md:p-2 custom-scrollbar">
          <div className="max-w-[1600px] mx-auto w-full">
            {activeTab === 'dashboard' && <Dashboard data={filteredData} rates={rates} />}
            {activeTab === 'reports' && <Reports data={filteredData} rates={rates} />}
            {activeTab === 'transactions' && <Transactions data={filteredData} onAddTransaction={handleAddTransaction} onUpdateTransaction={handleUpdateTransaction} onDeleteTransaction={handleDeleteTransaction} />}
            {activeTab === 'budgets' && <Budgets data={filteredData} onAddBudget={(b) => genericAdd('budgets', b)} onDeleteBudget={(id) => genericDelete('budgets', id)} />}
            {activeTab === 'goals' && <Goals data={filteredData} onAddGoal={(g) => genericAdd('goals', g)} onUpdateGoal={(id, val) => { const g = data.goals.find(x => x.id === id); if(g) genericUpdate('goals', {...g, currentAmount: val}) }} onDeleteGoal={(id) => genericDelete('goals', id)} />}
            {activeTab === 'wallets' && <Wallets data={filteredData} rates={rates} onAddWallet={handleAddWallet} onUpdateWallet={(w) => genericUpdate('wallets', w)} onDeleteWallet={(id) => genericDelete('wallets', id)} />}
            {activeTab === 'investments' && <Investments data={filteredData} rates={rates} onAddInvestment={(i) => genericAdd('investments', i)} onUpdateInvestment={(i) => genericUpdate('investments', i)} onDeleteInvestment={(id) => genericDelete('investments', id)} />}
            {activeTab === 'projections' && <Projections data={filteredData} />}
          </div>
        </main>

        <AIAssistant isOpen={isAIHomeOpen} onClose={() => setIsAIHomeOpen(false)} data={filteredData} />
      </div>
    </div>
  );
};

export default App;