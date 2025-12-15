
export enum TransactionType {
  EXPENSE = 'EXPENSE',
  INCOME = 'INCOME',
  TRANSFER = 'TRANSFER'
}

export enum WalletType {
  PERSONAL = 'PERSONAL',
  BUSINESS = 'BUSINESS',
  PROJECT = 'PROJECT',
  INVESTMENT = 'INVESTMENT'
}

export enum InvestmentType {
  STOCK = 'STOCK',
  FIXED_INCOME = 'FIXED_INCOME',
  CRYPTO = 'CRYPTO',
  REAL_ESTATE = 'REAL_ESTATE'
}

export type ViewMode = 'ALL' | 'PERSONAL' | 'BUSINESS' | 'BUSINESS2';

export interface Notification {
  id: string;
  type: 'WARNING' | 'SUCCESS' | 'INFO';
  message: string;
  timestamp: number;
}

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  balance: number;
  currency: string;
  bankProvider?: string; // e.g., 'NUBANK', 'ITAU', 'XP'
  isAutomated?: boolean;
  lastSync?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency?: string; // Added currency support
  category: string;
  subcategory?: string;
  date: string; // ISO Date string
  walletId: string;
  toWalletId?: string; // For transfers
  costCenter?: string; // For business
  paymentMethod?: string;
  notes?: string;
  isPending?: boolean;
  isRecurring?: boolean; // New field for subscriptions
}

export interface Investment {
  id: string;
  name: string;
  type: InvestmentType;
  amountInvested: number;
  currentValue: number;
  date: string;
  institution: string;
  currency: string; // 'BRL' | 'USD' | 'BTC'
  quantity?: number;
}

export interface Budget {
  id: string;
  category: string;
  limit: number;
  spent: number;
  currency?: string; // Added currency support
  period: 'MONTHLY' | 'WEEKLY';
  alertThreshold: number; // e.g., 0.8 for 80%
}

export interface Goal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency?: string; // Added currency support
  deadline: string;
  color: string;
  icon?: string;
}

export interface FinancialState {
  wallets: Wallet[];
  transactions: Transaction[];
  investments: Investment[];
  budgets: Budget[];
  goals: Goal[];
}