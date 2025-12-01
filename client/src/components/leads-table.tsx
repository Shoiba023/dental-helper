import { useState, useMemo } from "react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Star, ExternalLink, Phone, MapPin, Building2, MoreHorizontal, Pencil, Trash2, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { Lead, LeadStatus } from "@shared/schema";

const ITEMS_PER_PAGE = 25;

interface LeadsTableProps {
  leads: Lead[];
  onEdit: (lead: Lead) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, status: LeadStatus) => void;
  isDeleting?: boolean;
}

const statusConfig: Record<LeadStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive"; className: string }> = {
  new: { label: "New", variant: "default", className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/20" },
  contacted: { label: "Contacted", variant: "default", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/20" },
  qualified: { label: "Qualified", variant: "default", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/20" },
  not_interested: { label: "Not Interested", variant: "default", className: "bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/20" },
};

export function LeadsTable({ leads, onEdit, onDelete, onStatusChange, isDeleting }: LeadsTableProps) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(leads.length / ITEMS_PER_PAGE));
  
  const validCurrentPage = Math.min(currentPage, totalPages);
  
  const paginatedLeads = useMemo(() => {
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    const end = start + ITEMS_PER_PAGE;
    return leads.slice(start, end);
  }, [leads, currentPage, totalPages]);
  
  if (currentPage !== validCurrentPage && validCurrentPage > 0) {
    setCurrentPage(validCurrentPage);
  }

  const handleDeleteClick = (lead: Lead) => {
    setLeadToDelete(lead);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (leadToDelete) {
      onDelete(leadToDelete.id);
      setDeleteDialogOpen(false);
      setLeadToDelete(null);
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (leads.length === 0) {
    return (
      <Card className="fade-in">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
            <Building2 className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-medium text-foreground mb-2">No leads yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            Start by searching for dental clinics on Google Maps and adding them using the form above.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="font-semibold">Clinic</TableHead>
                  <TableHead className="font-semibold">City</TableHead>
                  <TableHead className="font-semibold">Phone</TableHead>
                  <TableHead className="font-semibold">Website</TableHead>
                  <TableHead className="font-semibold">Rating</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="font-semibold">Added</TableHead>
                  <TableHead className="font-semibold w-[70px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedLeads.map((lead) => {
                  const status = (lead.status || "new") as LeadStatus;
                  const statusInfo = statusConfig[status] || statusConfig.new;

                  return (
                    <TableRow 
                      key={lead.id} 
                      data-testid={`row-lead-${lead.id}`}
                      className="hover-elevate row-hover"
                    >
                      <TableCell>
                        <div className="flex items-start gap-2">
                          <div className="min-w-0">
                            <a
                              href={lead.googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                              data-testid={`link-clinic-${lead.id}`}
                            >
                              {lead.clinicName}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                            {lead.address && (
                              <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[200px]">
                                {lead.address}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-sm">
                          <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span>{lead.city}</span>
                          {lead.country && (
                            <span className="text-muted-foreground">({lead.country})</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {lead.phone ? (
                          <a
                            href={`tel:${lead.phone}`}
                            className="inline-flex items-center gap-1.5 text-sm hover:text-primary"
                            data-testid={`link-phone-${lead.id}`}
                          >
                            <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                            <span className="font-mono">{lead.phone}</span>
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {lead.website ? (
                          <a
                            href={lead.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-primary hover:underline inline-flex items-center gap-1 max-w-[150px] truncate"
                            data-testid={`link-website-${lead.id}`}
                          >
                            {new URL(lead.website).hostname.replace("www.", "")}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {lead.rating !== null && lead.rating !== undefined ? (
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                            <span className="text-sm font-medium">{lead.rating.toFixed(1)}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="min-h-10 px-3 gap-1.5"
                              data-testid={`button-status-${lead.id}`}
                            >
                              <Badge 
                                variant="outline" 
                                className={`text-xs font-medium ${statusInfo.className}`}
                              >
                                {statusInfo.label}
                              </Badge>
                              <ChevronDown className="w-3 h-3 text-muted-foreground" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            {(Object.keys(statusConfig) as LeadStatus[]).map((statusKey) => (
                              <DropdownMenuItem
                                key={statusKey}
                                onClick={() => onStatusChange(lead.id, statusKey)}
                                data-testid={`button-status-${statusKey}-${lead.id}`}
                              >
                                <Badge 
                                  variant="outline" 
                                  className={`text-xs ${statusConfig[statusKey].className}`}
                                >
                                  {statusConfig[statusKey].label}
                                </Badge>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">
                          {lead.createdAt ? format(new Date(lead.createdAt), "MMM d, yyyy") : "-"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="min-h-10 min-w-10"
                              data-testid={`button-actions-${lead.id}`}
                            >
                              <MoreHorizontal className="w-5 h-5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem 
                              onClick={() => onEdit(lead)}
                              className="py-3 px-4"
                              data-testid={`button-edit-${lead.id}`}
                            >
                              <Pencil className="w-4 h-4 mr-3" />
                              Edit Lead
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => handleDeleteClick(lead)}
                              className="py-3 px-4 text-destructive focus:text-destructive"
                              data-testid={`button-delete-${lead.id}`}
                            >
                              <Trash2 className="w-4 h-4 mr-3" />
                              Delete Lead
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          
          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-4 py-4 border-t">
              <p className="text-sm text-muted-foreground">
                Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1} to {Math.min(currentPage * ITEMS_PER_PAGE, leads.length)} of {leads.length} leads
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="min-h-10 gap-1"
                  data-testid="button-prev-page"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Previous</span>
                </Button>
                
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum: number;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }
                    
                    return (
                      <Button
                        key={pageNum}
                        variant={currentPage === pageNum ? "default" : "outline"}
                        size="sm"
                        onClick={() => handlePageChange(pageNum)}
                        className="min-h-10 min-w-10"
                        data-testid={`button-page-${pageNum}`}
                      >
                        {pageNum}
                      </Button>
                    );
                  })}
                </div>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="min-h-10 gap-1"
                  data-testid="button-next-page"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Lead</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{leadToDelete?.clinicName}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
              data-testid="button-confirm-delete"
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
