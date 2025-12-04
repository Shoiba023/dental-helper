import fs from "fs";
import path from "path";

interface RuleCondition {
  field: string;
  operator: "equals" | "notEquals" | "contains" | "notContains" | "greaterThan" | "lessThan" | "exists" | "notExists" | "matches";
  value: string | number | boolean | null;
}

interface RuleAction {
  type: "setField" | "addTag" | "removeTag" | "sendAlert" | "assignTier" | "skipSync" | "prioritize" | "flag";
  field?: string;
  value?: string | number | boolean;
  alertType?: "email" | "sms" | "webhook";
  message?: string;
}

interface LeadRule {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
  priority: number;
  conditions: RuleCondition[];
  conditionLogic: "all" | "any";
  actions: RuleAction[];
  createdAt: string;
  updatedAt: string;
  triggeredCount: number;
  lastTriggeredAt: string | null;
}

interface FraudAlert {
  id: string;
  leadId: number;
  clinicName: string;
  alertType: "high_risk" | "suspicious_pattern" | "duplicate" | "invalid_data" | "domain_issue";
  severity: "low" | "medium" | "high" | "critical";
  message: string;
  details: Record<string, any>;
  isResolved: boolean;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const RULES_FILE = path.join(DATA_DIR, "lead_rules.json");
const ALERTS_FILE = path.join(DATA_DIR, "fraud_alerts.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadRules(): LeadRule[] {
  ensureDataDir();
  try {
    if (fs.existsSync(RULES_FILE)) {
      return JSON.parse(fs.readFileSync(RULES_FILE, "utf-8"));
    }
  } catch (error) {
    console.error("[RULES] Error loading rules:", error);
  }
  return getDefaultRules();
}

function saveRules(rules: LeadRule[]) {
  ensureDataDir();
  fs.writeFileSync(RULES_FILE, JSON.stringify(rules, null, 2));
}

function loadAlerts(): FraudAlert[] {
  ensureDataDir();
  try {
    if (fs.existsSync(ALERTS_FILE)) {
      return JSON.parse(fs.readFileSync(ALERTS_FILE, "utf-8"));
    }
  } catch (error) {
    console.error("[ALERTS] Error loading alerts:", error);
  }
  return [];
}

function saveAlerts(alerts: FraudAlert[]) {
  ensureDataDir();
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2));
}

function getDefaultRules(): LeadRule[] {
  return [
    {
      id: "rule_high_score_priority",
      name: "High Score Priority",
      description: "Prioritize leads with score above 80",
      isActive: true,
      priority: 1,
      conditions: [
        { field: "score", operator: "greaterThan", value: 80 }
      ],
      conditionLogic: "all",
      actions: [
        { type: "addTag", value: "high-priority" },
        { type: "prioritize", value: true }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    },
    {
      id: "rule_fraud_detection",
      name: "Fraud Detection Alert",
      description: "Alert on high fraud risk leads",
      isActive: true,
      priority: 2,
      conditions: [
        { field: "aiFraudRiskScore", operator: "greaterThan", value: 70 }
      ],
      conditionLogic: "all",
      actions: [
        { type: "flag", value: "fraud-suspected" },
        { type: "sendAlert", alertType: "email", message: "High fraud risk lead detected" },
        { type: "skipSync", value: true }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    },
    {
      id: "rule_verified_email",
      name: "Verified Email Boost",
      description: "Boost leads with verified emails",
      isActive: true,
      priority: 3,
      conditions: [
        { field: "emailVerified", operator: "equals", value: "true" },
        { field: "emailConfidence", operator: "greaterThan", value: 80 }
      ],
      conditionLogic: "all",
      actions: [
        { type: "addTag", value: "verified-contact" },
        { type: "assignTier", value: "A" }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    },
    {
      id: "rule_no_website",
      name: "Missing Website Flag",
      description: "Flag leads without websites for manual review",
      isActive: true,
      priority: 4,
      conditions: [
        { field: "website", operator: "notExists", value: null }
      ],
      conditionLogic: "all",
      actions: [
        { type: "addTag", value: "needs-website" },
        { type: "assignTier", value: "C" }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    },
    {
      id: "rule_low_rating",
      name: "Low Rating Alert",
      description: "Alert on low-rated businesses",
      isActive: true,
      priority: 5,
      conditions: [
        { field: "rating", operator: "lessThan", value: 3.5 }
      ],
      conditionLogic: "all",
      actions: [
        { type: "addTag", value: "low-rating" },
        { type: "sendAlert", alertType: "email", message: "Low-rated business detected" }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    },
  ];
}

function evaluateCondition(lead: any, condition: RuleCondition): boolean {
  const fieldValue = lead[condition.field];
  
  switch (condition.operator) {
    case "equals":
      return String(fieldValue) === String(condition.value);
    case "notEquals":
      return String(fieldValue) !== String(condition.value);
    case "contains":
      return String(fieldValue).toLowerCase().includes(String(condition.value).toLowerCase());
    case "notContains":
      return !String(fieldValue).toLowerCase().includes(String(condition.value).toLowerCase());
    case "greaterThan":
      return Number(fieldValue) > Number(condition.value);
    case "lessThan":
      return Number(fieldValue) < Number(condition.value);
    case "exists":
      return fieldValue !== null && fieldValue !== undefined && fieldValue !== "";
    case "notExists":
      return fieldValue === null || fieldValue === undefined || fieldValue === "";
    case "matches":
      try {
        const regex = new RegExp(String(condition.value), "i");
        return regex.test(String(fieldValue));
      } catch {
        return false;
      }
    default:
      return false;
  }
}

function evaluateRule(lead: any, rule: LeadRule): boolean {
  if (!rule.isActive) return false;
  
  if (rule.conditionLogic === "all") {
    return rule.conditions.every(condition => evaluateCondition(lead, condition));
  } else {
    return rule.conditions.some(condition => evaluateCondition(lead, condition));
  }
}

export class LeadRulesEngine {
  private rules: LeadRule[];
  private alerts: FraudAlert[];
  private actionLog: Array<{ ruleId: string; leadId: number; action: RuleAction; timestamp: string }> = [];

  constructor() {
    this.rules = loadRules();
    this.alerts = loadAlerts();
    console.log(`[RULES] Loaded ${this.rules.length} rules and ${this.alerts.length} alerts`);
  }

  processLead(lead: any): { modifiedLead: any; triggeredRules: string[]; alerts: FraudAlert[] } {
    const modifiedLead = { ...lead };
    const triggeredRules: string[] = [];
    const newAlerts: FraudAlert[] = [];
    const tags: string[] = lead.tags ? [...lead.tags] : [];

    const sortedRules = [...this.rules].sort((a, b) => a.priority - b.priority);

    for (const rule of sortedRules) {
      if (evaluateRule(lead, rule)) {
        triggeredRules.push(rule.id);
        
        rule.triggeredCount++;
        rule.lastTriggeredAt = new Date().toISOString();

        for (const action of rule.actions) {
          switch (action.type) {
            case "setField":
              if (action.field) {
                modifiedLead[action.field] = action.value;
              }
              break;
            case "addTag":
              if (action.value && !tags.includes(String(action.value))) {
                tags.push(String(action.value));
              }
              break;
            case "removeTag":
              const tagIndex = tags.indexOf(String(action.value));
              if (tagIndex > -1) {
                tags.splice(tagIndex, 1);
              }
              break;
            case "assignTier":
              modifiedLead.aiLeadTier = action.value;
              break;
            case "skipSync":
              modifiedLead.skipSync = action.value;
              break;
            case "prioritize":
              modifiedLead.isPriority = action.value;
              break;
            case "flag":
              modifiedLead.flags = modifiedLead.flags || [];
              if (!modifiedLead.flags.includes(action.value)) {
                modifiedLead.flags.push(action.value);
              }
              break;
            case "sendAlert":
              const alert = this.createAlert(lead, rule, action);
              newAlerts.push(alert);
              break;
          }

          this.actionLog.push({
            ruleId: rule.id,
            leadId: lead.id,
            action,
            timestamp: new Date().toISOString(),
          });
        }
      }
    }

    modifiedLead.tags = tags;
    modifiedLead.rulesProcessedAt = new Date().toISOString();

    if (newAlerts.length > 0) {
      this.alerts.push(...newAlerts);
      saveAlerts(this.alerts);
    }

    saveRules(this.rules);

    return { modifiedLead, triggeredRules, alerts: newAlerts };
  }

  private createAlert(lead: any, rule: LeadRule, action: RuleAction): FraudAlert {
    const alert: FraudAlert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      leadId: lead.id,
      clinicName: lead.clinicName || "Unknown",
      alertType: this.determineAlertType(rule),
      severity: this.determineSeverity(lead, rule),
      message: action.message || `Rule "${rule.name}" triggered`,
      details: {
        ruleId: rule.id,
        ruleName: rule.name,
        leadScore: lead.score,
        fraudRiskScore: lead.aiFraudRiskScore,
        email: lead.email,
        city: lead.city,
      },
      isResolved: false,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: new Date().toISOString(),
    };

    console.log(`[ALERT] Created fraud alert: ${alert.id} for lead ${lead.id} - ${alert.message}`);
    return alert;
  }

  private determineAlertType(rule: LeadRule): FraudAlert["alertType"] {
    if (rule.id.includes("fraud")) return "high_risk";
    if (rule.id.includes("duplicate")) return "duplicate";
    if (rule.id.includes("domain")) return "domain_issue";
    if (rule.id.includes("invalid")) return "invalid_data";
    return "suspicious_pattern";
  }

  private determineSeverity(lead: any, rule: LeadRule): FraudAlert["severity"] {
    if (lead.aiFraudRiskScore > 80) return "critical";
    if (lead.aiFraudRiskScore > 60) return "high";
    if (lead.aiFraudRiskScore > 40) return "medium";
    return "low";
  }

  getRules(): LeadRule[] {
    return this.rules;
  }

  getRule(id: string): LeadRule | undefined {
    return this.rules.find(r => r.id === id);
  }

  createRule(data: Omit<LeadRule, "id" | "createdAt" | "updatedAt" | "triggeredCount" | "lastTriggeredAt">): LeadRule {
    const rule: LeadRule = {
      ...data,
      id: `rule_${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggeredAt: null,
    };

    this.rules.push(rule);
    saveRules(this.rules);
    console.log(`[RULES] Created rule: ${rule.name} (${rule.id})`);
    return rule;
  }

  updateRule(id: string, updates: Partial<LeadRule>): LeadRule | null {
    const index = this.rules.findIndex(r => r.id === id);
    if (index === -1) return null;

    this.rules[index] = {
      ...this.rules[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    saveRules(this.rules);
    return this.rules[index];
  }

  deleteRule(id: string): boolean {
    const index = this.rules.findIndex(r => r.id === id);
    if (index === -1) return false;

    this.rules.splice(index, 1);
    saveRules(this.rules);
    return true;
  }

  getAlerts(filters?: { isResolved?: boolean; severity?: string; alertType?: string }): FraudAlert[] {
    let filtered = [...this.alerts];

    if (filters?.isResolved !== undefined) {
      filtered = filtered.filter(a => a.isResolved === filters.isResolved);
    }
    if (filters?.severity) {
      filtered = filtered.filter(a => a.severity === filters.severity);
    }
    if (filters?.alertType) {
      filtered = filtered.filter(a => a.alertType === filters.alertType);
    }

    return filtered.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  resolveAlert(id: string, resolvedBy: string): FraudAlert | null {
    const alert = this.alerts.find(a => a.id === id);
    if (!alert) return null;

    alert.isResolved = true;
    alert.resolvedAt = new Date().toISOString();
    alert.resolvedBy = resolvedBy;

    saveAlerts(this.alerts);
    console.log(`[ALERT] Resolved alert ${id} by ${resolvedBy}`);
    return alert;
  }

  getStats(): {
    totalRules: number;
    activeRules: number;
    totalAlerts: number;
    unresolvedAlerts: number;
    alertsBySeverity: Record<string, number>;
    topTriggeredRules: Array<{ id: string; name: string; count: number }>;
  } {
    const alertsBySeverity: Record<string, number> = {};
    for (const alert of this.alerts) {
      alertsBySeverity[alert.severity] = (alertsBySeverity[alert.severity] || 0) + 1;
    }

    const topTriggeredRules = [...this.rules]
      .sort((a, b) => b.triggeredCount - a.triggeredCount)
      .slice(0, 5)
      .map(r => ({ id: r.id, name: r.name, count: r.triggeredCount }));

    return {
      totalRules: this.rules.length,
      activeRules: this.rules.filter(r => r.isActive).length,
      totalAlerts: this.alerts.length,
      unresolvedAlerts: this.alerts.filter(a => !a.isResolved).length,
      alertsBySeverity,
      topTriggeredRules,
    };
  }
}

export const leadRulesEngine = new LeadRulesEngine();
export default leadRulesEngine;
