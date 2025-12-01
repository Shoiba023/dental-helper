import type { Lead } from "@shared/schema";

const DLG_IMPORT_URL = process.env.DLG_IMPORT_URL;
const DLG_IMPORT_API_KEY = process.env.DLG_IMPORT_API_KEY;

interface SyncResult {
  success: boolean;
  importedCount?: number;
  updatedCount?: number;
  error?: string;
}

interface BulkSyncResult {
  success: boolean;
  importedCount: number;
  updatedCount: number;
  failedCount: number;
  error?: string;
}

function mapLeadStatusForDLG(status: string | null | undefined): string {
  const statusMap: Record<string, string> = {
    new: "New",
    contacted: "Contacted",
    qualified: "Qualified",
    not_interested: "NotInterested",
  };
  return statusMap[status || "new"] || "New";
}

function prepareLeadPayload(lead: Lead): Record<string, any> {
  return {
    clinicName: lead.clinicName,
    contactPerson: lead.contactPerson || null,
    phone: lead.phone || null,
    email: lead.email || null,
    website: lead.website || null,
    city: lead.city || null,
    country: lead.country || null,
    address: lead.address || null,
    googleMapsUrl: lead.googleMapsUrl || null,
    rating: lead.rating || null,
    notes: lead.notes || null,
    status: mapLeadStatusForDLG(lead.status),
    source: lead.source || "Dental Maps Lead Helper",
  };
}

export function isSyncConfigured(): boolean {
  return !!(DLG_IMPORT_URL && DLG_IMPORT_API_KEY);
}

export async function syncLeadToDLG(lead: Lead): Promise<SyncResult> {
  if (!DLG_IMPORT_URL || !DLG_IMPORT_API_KEY) {
    return { success: false, error: "DentalLeadGenius sync not configured" };
  }

  try {
    const payload = prepareLeadPayload(lead);
    
    const response = await fetch(DLG_IMPORT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DLG_IMPORT_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 401) {
        return { success: false, error: "Invalid API key for DentalLeadGenius" };
      }
      return { success: false, error: `Sync failed: ${response.status} - ${errorText}` };
    }

    const result = await response.json();
    return {
      success: true,
      importedCount: result.importedCount || (result.isNew ? 1 : 0),
      updatedCount: result.updatedCount || (result.isNew ? 0 : 1),
    };
  } catch (error: any) {
    console.error("Error syncing lead to DentalLeadGenius:", error);
    return { 
      success: false, 
      error: error.message || "Network error - could not reach DentalLeadGenius" 
    };
  }
}

export async function bulkSyncLeadsToDLG(leads: Lead[]): Promise<BulkSyncResult> {
  if (!DLG_IMPORT_URL || !DLG_IMPORT_API_KEY) {
    return { 
      success: false, 
      importedCount: 0, 
      updatedCount: 0, 
      failedCount: leads.length,
      error: "DentalLeadGenius sync not configured" 
    };
  }

  const bulkUrl = DLG_IMPORT_URL.replace("/import", "/bulk-import");
  
  try {
    const payload = leads.map(prepareLeadPayload);
    
    const response = await fetch(bulkUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DLG_IMPORT_API_KEY}`,
      },
      body: JSON.stringify({ leads: payload }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 401) {
        return { 
          success: false, 
          importedCount: 0, 
          updatedCount: 0, 
          failedCount: leads.length,
          error: "Invalid API key for DentalLeadGenius" 
        };
      }
      return { 
        success: false, 
        importedCount: 0, 
        updatedCount: 0, 
        failedCount: leads.length,
        error: `Bulk sync failed: ${response.status} - ${errorText}` 
      };
    }

    const result = await response.json();
    return {
      success: true,
      importedCount: result.importedCount || 0,
      updatedCount: result.updatedCount || 0,
      failedCount: result.failedCount || 0,
    };
  } catch (error: any) {
    console.error("Error bulk syncing leads to DentalLeadGenius:", error);
    return { 
      success: false, 
      importedCount: 0, 
      updatedCount: 0, 
      failedCount: leads.length,
      error: error.message || "Network error - could not reach DentalLeadGenius" 
    };
  }
}

export function getSyncStatus(): { configured: boolean; url: string | null } {
  return {
    configured: isSyncConfigured(),
    url: DLG_IMPORT_URL || null,
  };
}
