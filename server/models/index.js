/**
 * Canonical MongoDB Models Export
 * Single source of truth for all Mongoose model definitions
 */

import User from './User.js';
import Account from './Account.js';
import Position from './Position.js';
import TradeHistory from './TradeHistory.js';
import Ledger from './Ledger.js';
import BacktestResult from './BacktestResult.js';
import OptimizationResult from './OptimizationResult.js';
import PaperSession from './PaperSession.js';
import Experiment from './Experiment.js';
import PortfolioResult from './PortfolioResult.js';
import ValidationReport from './ValidationReport.js';
import PaperValidationSnapshot from './PaperValidationSnapshot.js';
import AuthSession from './AuthSession.js';
import HistoricalCandle from './HistoricalCandle.js';

export {
  User,
  Account,
  Position,
  TradeHistory,
  Ledger,
  BacktestResult,
  OptimizationResult,
  PaperSession as PaperSessionModel,
  Experiment as ExperimentModel,
  PortfolioResult as PortfolioResultModel,
  ValidationReport as ValidationReportModel,
  PaperValidationSnapshot as PaperValidationSnapshotModel,
  AuthSession as AuthSessionModel,
  HistoricalCandle as HistoricalCandleModel,
};
