// Fixed choices offered by the forms. Values are stable keys; labels are translated on screen.
import type { Department, EmploymentType } from './types'

export const SOFTWARE_OPTIONS = ['Microsoft 365', 'Microsoft Teams', 'SAP ERP', 'Salesforce', 'AutoCAD', 'SolidWorks', 'Visual Studio Code', 'GitLab', 'Power BI', 'Jira']

export const PERMISSION_OPTIONS = ['VPN remote access', 'Shared engineering drive', 'Finance reporting', 'Production floor access', 'Admin rights (local)', 'CRM read/write']

export const LOCATIONS = ['Lyon, France', 'Paris, France', 'Nantes, France', 'Munich, Germany', 'Jönköping, Sweden']

export const DEPARTMENTS: Department[] = ['Engineering', 'R&D', 'Sales', 'Marketing', 'Service', 'Human Resources', 'IT', 'Finance', 'Operations', 'Supply Chain']

export const EMPLOYMENT_TYPES: EmploymentType[] = ['Permanent (CDI)', 'Fixed-term (CDD)', 'Apprenticeship', 'Internship', 'Contractor']
