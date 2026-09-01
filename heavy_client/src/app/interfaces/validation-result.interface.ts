import { ValidationIssue } from './validation-issue.interface';

export interface ValidationResult { 
    ok: boolean; 
    issues: ValidationIssue[]; 
}
