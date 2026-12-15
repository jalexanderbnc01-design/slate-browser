import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  ActionTraceEntry,
  BrowserTask,
  RecordedStep,
  RecordedWorkflow,
  ResearchArtifact,
} from '../types';

export interface OperatorStateSnapshot {
  tasks: BrowserTask[];
  traces: ActionTraceEntry[];
  workflows: RecordedWorkflow[];
  artifacts: ResearchArtifact[];
}

export class OperatorStore {
  readonly baseDir: string;
  private state: OperatorStateSnapshot;

  constructor(baseDir = path.resolve(process.cwd(), 'data', 'slate-browser')) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
    this.state = {
      tasks: this.readJsonFile<BrowserTask[]>('tasks.json', []),
      traces: this.readJsonFile<ActionTraceEntry[]>('traces.json', []),
      workflows: this.readJsonFile<RecordedWorkflow[]>('workflows.json', []),
      artifacts: this.readJsonFile<ResearchArtifact[]>('research.json', []),
    };
  }

  private resolveSafeFile(filename: string): string {
    const safe = path.basename(filename);
    const target = path.resolve(this.baseDir, safe);
    if (!target.startsWith(this.baseDir + path.sep)) {
      throw new Error(`Invalid storage path: ${filename}`);
    }
    return target;
  }

  private readJsonFile<T>(filename: string, fallback: T): T {
    try {
      const filePath = this.resolveSafeFile(filename);
      if (!fs.existsSync(filePath)) return fallback;
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJsonFile(filename: string, data: unknown) {
    const filePath = this.resolveSafeFile(filename);
    const tempPath = `${filePath}.${randomUUID().slice(0, 6)}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
  }

  getSnapshot(): OperatorStateSnapshot {
    return {
      tasks: [...this.state.tasks],
      traces: [...this.state.traces],
      workflows: [...this.state.workflows],
      artifacts: [...this.state.artifacts],
    };
  }

  // Tasks
  listTasks(): BrowserTask[] {
    return [...this.state.tasks];
  }

  upsertTask(task: BrowserTask): BrowserTask {
    const idx = this.state.tasks.findIndex((t) => t.id === task.id);
    if (idx >= 0) {
      this.state.tasks[idx] = task;
    } else {
      this.state.tasks = [task, ...this.state.tasks].slice(0, 50);
    }
    this.writeJsonFile('tasks.json', this.state.tasks);
    return task;
  }

  updateTask(taskId: string, patch: Partial<BrowserTask>): BrowserTask | null {
    const idx = this.state.tasks.findIndex((t) => t.id === taskId);
    if (idx < 0) return null;
    const updated: BrowserTask = {
      ...this.state.tasks[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.state.tasks[idx] = updated;
    this.writeJsonFile('tasks.json', this.state.tasks);
    return updated;
  }

  // Traces
  listTraces(taskId?: string): ActionTraceEntry[] {
    if (taskId) return this.state.traces.filter((t) => t.taskId === taskId);
    return [...this.state.traces];
  }

  appendTrace(entry: ActionTraceEntry): ActionTraceEntry {
    const existingIdx = this.state.traces.findIndex((t) => t.actionId === entry.actionId);
    if (existingIdx >= 0) {
      this.state.traces[existingIdx] = entry;
    } else {
      this.state.traces = [entry, ...this.state.traces].slice(0, 250);
    }
    this.writeJsonFile('traces.json', this.state.traces);
    return entry;
  }

  clearTraces() {
    this.state.traces = [];
    this.writeJsonFile('traces.json', []);
  }

  // Workflows
  listWorkflows(): RecordedWorkflow[] {
    return [...this.state.workflows];
  }

  getWorkflow(id: string): RecordedWorkflow | undefined {
    return this.state.workflows.find((w) => w.id === id);
  }

  saveWorkflow(input: {
    id?: string;
    name: string;
    description?: string;
    steps: RecordedStep[];
  }): RecordedWorkflow {
    const now = new Date().toISOString();
    const sanitizedSteps = input.steps.map((step) => ({
      ...step,
      value: step.redacted ? '[REDACTED]' : step.value,
    }));
    const validation = this.validateWorkflowSteps(sanitizedSteps);
    if (input.id) {
      const existing = this.state.workflows.find((w) => w.id === input.id);
      if (existing) {
        const updated: RecordedWorkflow = {
          ...existing,
          name: input.name || existing.name,
          description: input.description ?? existing.description,
          steps: sanitizedSteps,
          updatedAt: now,
          validated: validation.valid,
          validationNotes: validation.notes,
        };
        this.state.workflows = this.state.workflows.map((w) => (w.id === input.id ? updated : w));
        this.writeJsonFile('workflows.json', this.state.workflows);
        return updated;
      }
    }
    const created: RecordedWorkflow = {
      id: `wf-${randomUUID().slice(0, 8)}`,
      name: input.name || `Workflow ${this.state.workflows.length + 1}`,
      description: input.description || `${sanitizedSteps.length} recorded browser step(s)`,
      createdAt: now,
      updatedAt: now,
      validated: validation.valid,
      validationNotes: validation.notes,
      steps: sanitizedSteps,
    };
    this.state.workflows = [created, ...this.state.workflows].slice(0, 60);
    this.writeJsonFile('workflows.json', this.state.workflows);
    return created;
  }

  deleteWorkflow(id: string): boolean {
    const before = this.state.workflows.length;
    this.state.workflows = this.state.workflows.filter((w) => w.id !== id);
    if (this.state.workflows.length !== before) {
      this.writeJsonFile('workflows.json', this.state.workflows);
      return true;
    }
    return false;
  }

  validateWorkflowSteps(steps: RecordedStep[]): { valid: boolean; notes: string } {
    if (!steps.length) {
      return { valid: false, notes: 'Workflow has no steps.' };
    }
    for (const [idx, step] of steps.entries()) {
      if (step.type === 'goto' && !step.url) {
        return { valid: false, notes: `Step ${idx + 1} (goto) is missing a URL.` };
      }
      if ((step.type === 'click' || step.type === 'type' || step.type === 'select') && !step.selector) {
        return { valid: false, notes: `Step ${idx + 1} (${step.type}) is missing a target selector.` };
      }
      if (step.redacted) {
        return { valid: false, notes: `Step ${idx + 1} contains redacted credentials and requires manual entry during replay.` };
      }
    }
    return { valid: true, notes: `Validated ${steps.length} step(s) with no unredacted secrets.` };
  }

  // Research Artifacts
  listArtifacts(): ResearchArtifact[] {
    return [...this.state.artifacts];
  }

  addArtifact(input: Omit<ResearchArtifact, 'id' | 'collectedAt' | 'citation'> & { citation?: string }): ResearchArtifact {
    const collectedAt = new Date().toISOString();
    const sourceUrl = input.sourceUrl || 'about:blank';
    const sourceTitle = input.sourceTitle || input.title || sourceUrl;
    const citation = input.citation || `${sourceTitle}. Retrieved ${collectedAt.slice(0, 10)}, from ${sourceUrl}`;
    const artifact: ResearchArtifact = {
      ...input,
      id: `art-${randomUUID().slice(0, 8)}`,
      sourceUrl,
      sourceTitle,
      collectedAt,
      citation,
      tags: Array.isArray(input.tags) ? input.tags : [],
    };
    this.state.artifacts = [artifact, ...this.state.artifacts].slice(0, 200);
    this.writeJsonFile('research.json', this.state.artifacts);
    return artifact;
  }

  deleteArtifact(id: string): boolean {
    const before = this.state.artifacts.length;
    this.state.artifacts = this.state.artifacts.filter((a) => a.id !== id);
    if (this.state.artifacts.length !== before) {
      this.writeJsonFile('research.json', this.state.artifacts);
      return true;
    }
    return false;
  }
}
