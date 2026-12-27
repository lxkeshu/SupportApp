import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  ImagePlus,
  Lock,
  Mail,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  cancelAssignmentRequest,
  claimTicket,
  fetchAgents,
  fetchCategories,
  getTicket,
  listTicketEvents,
  listTicketMessages,
  postTicketMessage,
  requestTicketAssignment,
  respondAssignmentRequest,
  sendCustomerEmail,
  updateTicket,
} from '../api/tickets.js';
import { PriorityBadge, StatusBadge, TicketIdBadge } from '../components/TicketBadges.jsx';
import { Alert, AlertDescription } from '../components/ui/alert.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select } from '../components/ui/select.jsx';
import { Separator } from '../components/ui/separator.jsx';
import { Textarea } from '../components/ui/textarea.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { buildEmailFromTemplate, EMAIL_TEMPLATES } from '../lib/emailTemplates.js';

const STATUSES = ['new', 'open', 'pending', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const EVENT_LABELS = {
  status_changed: 'Status changed',
  priority_changed: 'Priority changed',
  category_changed: 'Category changed',
  assignee_changed: 'Assignee changed',
  assignment_requested: 'Assignment requested',
  assignment_accepted: 'Assignment accepted',
  assignment_rejected: 'Assignment rejected',
  assignment_cancelled: 'Assignment request cancelled',
  email_sent: 'Customer email sent',
  email_delivered: 'Email delivered (SendGrid)',
  email_bounced: 'Email bounced (SendGrid)',
  email_opened: 'Email opened (SendGrid)',
  email_clicked: 'Email link clicked (SendGrid)',
  customer_replied: 'Customer replied via Gmail',
};

const REVIEW_PLATFORMS = [
  { key: 'g2', label: 'G2' },
  { key: 'capterra', label: 'Capterra' },
  { key: 'google', label: 'Google' },
  { key: 'social', label: 'Social' },
];

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_IMAGES = 5;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TicketDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Editable Issue & Reviews form state
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editSubCategory, setEditSubCategory] = useState('');
  const [editRca, setEditRca] = useState('');
  const [editReviews, setEditReviews] = useState({ g2: '', capterra: '', google: '', social: '' });

  // Assignment Request state
  const [targetAgentId, setTargetAgentId] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [assignSuccess, setAssignSuccess] = useState('');

  // Note composer state
  const [noteBody, setNoteBody] = useState('');
  const [noteAttachments, setNoteAttachments] = useState([]);
  const [noteAttachError, setNoteAttachError] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [noteError, setNoteError] = useState('');

  // Customer email composer state
  const [emailTemplate, setEmailTemplate] = useState('acknowledgement');
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [emailSuccess, setEmailSuccess] = useState('');

  const [propSaving, setPropSaving] = useState(false);
  const [propError, setPropError] = useState('');
  const [propMessage, setPropMessage] = useState('');

  const applyTemplateToComposer = useCallback(
    (tplId, t) => {
      if (!t) return;
      const built = buildEmailFromTemplate(tplId, {
        ticketNumber: t.ticketNumber || 'TKT',
        ticketSubject: t.subject || '',
        customerName: t.customerDetails?.name || 'Customer',
        rca: t.rca || '',
        agentName: user?.name || 'Support Agent',
      });
      setEmailTo(t.customerDetails?.email || '');
      setEmailSubject(built.subject);
      setEmailBody(built.body);
    },
    [user?.name]
  );

  const syncIssueFormFromTicket = useCallback((t) => {
    if (!t) return;
    setEditCategoryId(t.categoryId?.id || t.categoryId || '');
    setEditSubCategory(t.subCategory || '');
    setEditRca(t.rca || '');
    setEditReviews({
      g2: t.reviews?.g2 || '',
      capterra: t.reviews?.capterra || '',
      google: t.reviews?.google || '',
      social: t.reviews?.social || '',
    });
  }, []);

  const refreshTicketData = useCallback(async () => {
    const [ticketRes, msgRes, eventRes] = await Promise.all([
      getTicket(id),
      listTicketMessages(id),
      listTicketEvents(id),
    ]);
    setTicket(ticketRes.ticket);
    syncIssueFormFromTicket(ticketRes.ticket);
    setMessages(msgRes.messages);
    setEvents(eventRes.events);
  }, [id, syncIssueFormFromTicket]);

  useEffect(() => {
    let active = true;

    Promise.all([
      getTicket(id),
      listTicketMessages(id),
      listTicketEvents(id),
      fetchCategories(),
      fetchAgents(),
    ])
      .then(([ticketRes, msgRes, eventRes, categoriesRes, agentsRes]) => {
        if (!active) return;
        setTicket(ticketRes.ticket);
        syncIssueFormFromTicket(ticketRes.ticket);
        applyTemplateToComposer('acknowledgement', ticketRes.ticket);
        setMessages(msgRes.messages);
        setEvents(eventRes.events);
        setCategories(categoriesRes.categories || []);
        setAgents(agentsRes.agents || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load ticket.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, syncIssueFormFromTicket, applyTemplateToComposer]);

  async function handleNoteImages(e) {
    setNoteAttachError('');
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (noteAttachments.length + files.length > MAX_IMAGES) {
      setNoteAttachError(`You can attach up to ${MAX_IMAGES} images per note.`);
      return;
    }

    const next = [];
    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setNoteAttachError(`${file.name}: only PNG, JPEG, WEBP, or GIF images are allowed.`);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setNoteAttachError(`${file.name}: image must be 2 MB or smaller.`);
        return;
      }
      const dataUrl = await readFileAsDataUrl(file);
      next.push({
        name: file.name,
        mimeType: file.type,
        size: file.size,
        dataUrl,
      });
    }

    setNoteAttachments((prev) => [...prev, ...next]);
  }

  function removeNoteAttachment(index) {
    setNoteAttachments((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSendNote(e) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setNoteError('');
    setNoteSubmitting(true);

    try {
      await postTicketMessage(id, {
        body: noteBody,
        attachments: noteAttachments,
      });
      setNoteBody('');
      setNoteAttachments([]);
      await refreshTicketData();
    } catch (err) {
      setNoteError(err.message || 'Failed to save note.');
    } finally {
      setNoteSubmitting(false);
    }
  }

  async function handlePropertyChange(patch) {
    setPropSaving(true);
    setPropError('');
    setPropMessage('');
    try {
      const res = await updateTicket(id, patch);
      setTicket(res.ticket);
      syncIssueFormFromTicket(res.ticket);
      const eventRes = await listTicketEvents(id);
      setEvents(eventRes.events);
      setPropMessage('Saved.');
    } catch (err) {
      setPropError(err.message || 'Failed to update ticket.');
    } finally {
      setPropSaving(false);
    }
  }

  async function handleSaveIssueAndReviews(e) {
    e.preventDefault();
    await handlePropertyChange({
      categoryId: editCategoryId || null,
      subCategory: editSubCategory,
      rca: editRca,
      reviews: editReviews,
    });
  }

  async function handleSendAssignmentRequest(e) {
    e.preventDefault();
    if (!targetAgentId || !requestNote.trim()) return;
    setAssignSaving(true);
    setAssignError('');
    setAssignSuccess('');

    try {
      await requestTicketAssignment(id, {
        toAgentId: targetAgentId,
        note: requestNote.trim(),
      });
      setTargetAgentId('');
      setRequestNote('');
      await refreshTicketData();
      setAssignSuccess('Assignment request sent.');
    } catch (err) {
      setAssignError(err.message || 'Failed to send assignment request.');
    } finally {
      setAssignSaving(false);
    }
  }

  async function handleRespondAssignment(decision) {
    const trimmedNote = responseNote.trim();
    if (decision === 'reject' && trimmedNote.length < 2) {
      setAssignError('Please enter a note explaining why you are rejecting this assignment.');
      return;
    }

    setAssignSaving(true);
    setAssignError('');
    setAssignSuccess('');

    try {
      await respondAssignmentRequest(id, {
        decision,
        note: trimmedNote,
      });
      setResponseNote('');
      await refreshTicketData();
      setAssignSuccess(
        decision === 'accept' ? 'Assignment accepted.' : 'Assignment request rejected.'
      );
    } catch (err) {
      setAssignError(err.message || 'Failed to respond to assignment request.');
    } finally {
      setAssignSaving(false);
    }
  }

  async function handleCancelAssignmentRequest() {
    setAssignSaving(true);
    setAssignError('');
    setAssignSuccess('');

    try {
      await cancelAssignmentRequest(id);
      await refreshTicketData();
      setAssignSuccess('Assignment request cancelled.');
    } catch (err) {
      setAssignError(err.message || 'Failed to cancel assignment request.');
    } finally {
      setAssignSaving(false);
    }
  }

  async function handleClaimTicket() {
    setPropSaving(true);
    setPropError('');
    try {
      await claimTicket(id);
      await refreshTicketData();
      setPropMessage('Ticket claimed.');
    } catch (err) {
      setPropError(err.message || 'Failed to claim ticket.');
    } finally {
      setPropSaving(false);
    }
  }

  async function handleSendCustomerEmail(markResolved = false) {
    setEmailError('');
    setEmailSuccess('');
    setEmailSending(true);

    try {
      const res = await sendCustomerEmail(id, {
        to: emailTo,
        subject: emailSubject,
        body: emailBody,
        templateId: emailTemplate,
        markResolved,
      });
      await refreshTicketData();
      setEmailSuccess(
        markResolved
          ? `Email sent (${res.delivery?.provider || 'sendgrid'}) and ticket marked resolved.`
          : `Email sent to ${emailTo} (${res.delivery?.provider || 'sendgrid'}).`
      );
    } catch (err) {
      setEmailError(err.message || 'Failed to send email.');
    } finally {
      setEmailSending(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-muted-foreground">
        Loading ticket...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Alert variant="destructive">
          <AlertDescription>{error || 'Ticket not found.'}</AlertDescription>
        </Alert>
        <Link
          to="/tickets"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-foreground underline underline-offset-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tickets
        </Link>
      </div>
    );
  }

  const isTicketOwner = ticket.assigneeId?.id === user?.id;
  const selectedCategory = categories.find((c) => c.id === editCategoryId) || null;
  const subCategoryOptions = selectedCategory?.subCategories || [];
  const issueSectionComplete = Boolean(
    (ticket.categoryId?.id || ticket.categoryId) && ticket.subCategory?.trim() && ticket.rca?.trim()
  );

  const pendingReq =
    ticket.assignmentRequest?.status === 'pending' ? ticket.assignmentRequest : null;
  const isRequestedTarget = pendingReq && pendingReq.toAgentId?.id === user?.id;
  const canCancelRequest =
    pendingReq && (isTicketOwner || pendingReq.fromAgentId?.id === user?.id);
  const transferableAgents = agents.filter((ag) => ag.id !== ticket.assigneeId?.id);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tickets
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main ticket column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Header & Description */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <TicketIdBadge ticket={ticket} />
                    {ticket.source === 'email' && (
                      <Badge variant="secondary" className="text-xs">
                        Inbound Email
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-xl sm:text-2xl">{ticket.subject}</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={ticket.status} />
                  <PriorityBadge priority={ticket.priority} />
                </div>
              </div>
              <CardDescription className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span>Created: {new Date(ticket.createdAt).toLocaleString()}</span>
                {ticket.createdById?.name && <span>Created by: {ticket.createdById.name}</span>}
                {ticket.firstResponseDueAt && (
                  <span>
                    First response due: {new Date(ticket.firstResponseDueAt).toLocaleString()}
                  </span>
                )}
                {ticket.firstRespondedAt && (
                  <span>Responded: {new Date(ticket.firstRespondedAt).toLocaleString()}</span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 text-sm">
                {ticket.description}
              </div>
            </CardContent>
          </Card>

          {/* Pending Assignment Request Banner */}
          {pendingReq && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">Pending Assignment Request</CardTitle>
                  <Badge variant="secondary">Awaiting response</Badge>
                </div>
                <CardDescription>
                  <span className="font-medium text-foreground">
                    {pendingReq.fromAgentId?.name || 'An agent'}
                  </span>{' '}
                  requested to assign this ticket to{' '}
                  <span className="font-medium text-foreground">
                    {pendingReq.toAgentId?.name || 'another agent'}
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="text-xs font-medium text-muted-foreground">Attached Note</p>
                  <p className="mt-1 whitespace-pre-wrap">{pendingReq.note}</p>
                </div>

                {assignError && (
                  <Alert variant="destructive">
                    <AlertDescription>{assignError}</AlertDescription>
                  </Alert>
                )}

                {isRequestedTarget && (
                  <div className="space-y-3">
                    <Input
                      value={responseNote}
                      onChange={(e) => setResponseNote(e.target.value)}
                      placeholder="Add response note (required if rejecting)..."
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={assignSaving}
                        onClick={() => handleRespondAssignment('accept')}
                      >
                        <Check className="h-4 w-4" />
                        Accept Assignment
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={assignSaving}
                        onClick={() => handleRespondAssignment('reject')}
                      >
                        <X className="h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                  </div>
                )}

                {!isRequestedTarget && canCancelRequest && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={assignSaving}
                    onClick={handleCancelAssignmentRequest}
                  >
                    Cancel Request
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* Customer Details Card */}
          {ticket.customerDetails && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Customer Details</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs text-muted-foreground">Name</dt>
                    <dd className="mt-0.5 font-medium">{ticket.customerDetails.name}</dd>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs text-muted-foreground">Phone Number</dt>
                    <dd className="mt-0.5 font-medium">{ticket.customerDetails.number}</dd>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs text-muted-foreground">Email</dt>
                    <dd className="mt-0.5 truncate font-medium">{ticket.customerDetails.email}</dd>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs text-muted-foreground">Client</dt>
                    <dd className="mt-0.5 font-medium">
                      {ticket.customerDetails.isAnonymousClient
                        ? 'Anonymous'
                        : ticket.customerDetails.clientName || '—'}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          )}

          {/* Issue Summary Card */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Issue</CardTitle>
                <Badge variant={issueSectionComplete ? 'secondary' : 'outline'}>
                  {issueSectionComplete ? 'Complete' : 'Incomplete (required to resolve)'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Category</p>
                  <p className="mt-0.5 font-medium">{ticket.categoryId?.name || 'Not set'}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Sub-category</p>
                  <p className="mt-0.5 font-medium">{ticket.subCategory || 'Not set'}</p>
                </div>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">RCA (Root Cause Analysis)</p>
                <p className="mt-1 whitespace-pre-wrap">
                  {ticket.rca ? ticket.rca : 'No RCA notes recorded yet.'}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Attached Ticket Images Card (Download links) */}
          {Array.isArray(ticket.images) && ticket.images.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Ticket Attachments ({ticket.images.length})</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {ticket.images.map((img, idx) => (
                  <Button key={`${img.name}-${idx}`} variant="outline" size="sm" asChild>
                    <a href={img.dataUrl} download={img.name}>
                      <Download className="h-3.5 w-3.5" />
                      <span>Download {img.name}</span>
                    </a>
                  </Button>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Review Links Card */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Review Links</CardTitle>
                <Badge variant="outline">Optional</Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {REVIEW_PLATFORMS.map(({ key, label }) => {
                const url = ticket.reviews?.[key];
                return (
                  <div key={key} className="rounded-lg border bg-muted/30 p-3 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-foreground underline underline-offset-4"
                      >
                        <span className="truncate">{url}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">Not provided</p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Send Email to Customer Section (Mandatory to Resolve) */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <CardTitle>Send Email to Customer</CardTitle>
                </div>
                {ticket.customerEmailSentAt ? (
                  <Badge variant="secondary" className="gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Email Sent
                  </Badge>
                ) : (
                  <Badge variant="destructive">Required to resolve</Badge>
                )}
              </div>
              <CardDescription>
                Choose a template, customize the message, and send via SendGrid. Sending a customer
                email is mandatory before resolving or closing any ticket.
              </CardDescription>
              {ticket.emailTracking && (
                <div className="flex flex-wrap gap-2 pt-1 text-xs">
                  <Badge variant="outline">
                    Delivered: {ticket.emailTracking.deliveredCount || 0}
                  </Badge>
                  <Badge variant="outline">
                    Opened: {ticket.emailTracking.openCount || 0}
                  </Badge>
                  <Badge variant="outline">
                    Clicked: {ticket.emailTracking.clickCount || 0}
                  </Badge>
                  <Badge
                    variant={ticket.emailTracking.bounceCount > 0 ? 'destructive' : 'outline'}
                  >
                    Bounced: {ticket.emailTracking.bounceCount || 0}
                  </Badge>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {emailError && (
                <Alert variant="destructive">
                  <AlertDescription>{emailError}</AlertDescription>
                </Alert>
              )}
              {emailSuccess && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {emailSuccess}
                </p>
              )}

              {!isTicketOwner ? (
                <p className="text-xs text-muted-foreground">
                  Only {ticket.assigneeId?.name || 'the assigned agent'} can send customer emails for
                  this ticket.
                </p>
              ) : ticket.status === 'closed' ? (
                <p className="text-xs text-muted-foreground">
                  This ticket is closed and cannot send customer emails.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="email-template">Email Template</Label>
                      <Select
                        id="email-template"
                        value={emailTemplate}
                        onChange={(e) => {
                          const tplId = e.target.value;
                          setEmailTemplate(tplId);
                          applyTemplateToComposer(tplId, ticket);
                        }}
                      >
                        {EMAIL_TEMPLATES.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="email-to">To *</Label>
                      <Input
                        id="email-to"
                        type="email"
                        required
                        value={emailTo}
                        onChange={(e) => setEmailTo(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email-subject">Subject *</Label>
                    <Input
                      id="email-subject"
                      required
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email-body">Message *</Label>
                    <Textarea
                      id="email-body"
                      required
                      rows={6}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={emailSending}
                      onClick={() => handleSendCustomerEmail(false)}
                    >
                      <Send className="h-3.5 w-3.5" />
                      {emailSending ? 'Sending...' : 'Send Email'}
                    </Button>
                    <Button
                      type="button"
                      disabled={emailSending}
                      onClick={() => handleSendCustomerEmail(true)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {emailSending ? 'Sending...' : 'Send Email & Resolve'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Conversation Thread (Notes + Assignment Request/Rejection Cards) */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Conversation ({messages.length})
            </h2>

            {messages.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="p-6 text-center text-sm text-muted-foreground">
                  No notes yet. Any agent can add a note below.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {messages.map((msg) => {
                  const isAssignmentEntry = msg.kind && msg.kind !== 'note';

                  return (
                    <Card key={msg.id} className={isAssignmentEntry ? 'bg-muted/30' : ''}>
                      <CardContent className="space-y-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">
                              {msg.authorId?.name || msg.senderName || 'Customer'}
                            </span>
                            {msg.authorId?.role ? (
                              <Badge variant="secondary" className="capitalize">
                                {msg.authorId.role}
                              </Badge>
                            ) : (
                              msg.kind === 'customer_reply' && (
                                <Badge variant="outline">Customer</Badge>
                              )
                            )}
                          </div>
                          <span className="text-muted-foreground">
                            {new Date(msg.createdAt).toLocaleString()}
                          </span>
                        </div>

                        {isAssignmentEntry && msg.heading ? (
                          <div className="space-y-1 pt-0.5">
                            <h3 className="text-sm font-semibold text-foreground">
                              {msg.heading}
                            </h3>
                            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                              {msg.body}
                            </p>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap text-sm">{msg.body}</p>
                        )}

                        {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            {msg.attachments.map((att, idx) => (
                              <Button
                                key={`${att.name}-${idx}`}
                                variant="outline"
                                size="sm"
                                asChild
                              >
                                <a href={att.dataUrl} download={att.name}>
                                  <Download className="h-3.5 w-3.5" />
                                  <span>
                                    Download {att.name}
                                    {att.size ? ` (${formatFileSize(att.size)})` : ''}
                                  </span>
                                </a>
                              </Button>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Note Composer (Anyone can add a note + attach images) */}
          {ticket.status === 'closed' ? (
            <Card className="bg-muted/40">
              <CardContent className="p-4 text-sm text-muted-foreground">
                This ticket is closed and does not accept new notes.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-5">
                <form onSubmit={handleSendNote} className="space-y-3">
                  <Label htmlFor="note-body">Add Note</Label>

                  {noteError && (
                    <Alert variant="destructive">
                      <AlertDescription>{noteError}</AlertDescription>
                    </Alert>
                  )}

                  {noteAttachError && (
                    <Alert variant="destructive">
                      <AlertDescription>{noteAttachError}</AlertDescription>
                    </Alert>
                  )}

                  <Textarea
                    id="note-body"
                    required
                    rows={4}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Write a note for this ticket..."
                  />

                  {noteAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {noteAttachments.map((img, idx) => (
                        <div
                          key={`${img.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs"
                        >
                          <span className="max-w-[180px] truncate">{img.name}</span>
                          <span className="text-muted-foreground">
                            ({formatFileSize(img.size)})
                          </span>
                          <button
                            type="button"
                            onClick={() => removeNoteAttachment(idx)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`Remove ${img.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <Label
                        htmlFor="note-images"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        Attach Image
                      </Label>
                      <input
                        id="note-images"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        multiple
                        onChange={handleNoteImages}
                        className="sr-only"
                      />
                    </div>

                    <Button type="submit" disabled={noteSubmitting}>
                      {noteSubmitting ? 'Saving...' : 'Add Note'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-6">
          {!isTicketOwner && (
            <Alert>
              <AlertDescription className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Only{' '}
                  <span className="font-medium">
                    {ticket.assigneeId?.name || 'the assigned agent'}
                  </span>{' '}
                  can update or reassign this ticket. Anyone can add a note.
                </span>
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Properties</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {propError && (
                <Alert variant="destructive">
                  <AlertDescription>{propError}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="ticket-status">Status</Label>
                <Select
                  id="ticket-status"
                  disabled={!isTicketOwner || propSaving}
                  value={ticket.status}
                  onChange={(e) => handlePropertyChange({ status: e.target.value })}
                  className="capitalize"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
                {isTicketOwner && !issueSectionComplete && (
                  <p className="text-[11px] text-muted-foreground">
                    Complete the Issue section (Category, Sub-category, RCA) below before resolving
                    or closing.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="ticket-priority">Priority</Label>
                <Select
                  id="ticket-priority"
                  disabled={!isTicketOwner || propSaving}
                  value={ticket.priority}
                  onChange={(e) => handlePropertyChange({ priority: e.target.value })}
                  className="capitalize"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </div>

              <Separator />

              <div className="space-y-2 text-xs text-muted-foreground">
                <p>
                  Current Assignee:{' '}
                  <span className="font-medium text-foreground">
                    {ticket.assigneeId?.name || 'Unassigned'}
                  </span>
                </p>
                {ticket.assignedById?.name && (
                  <p>
                    Assigned by:{' '}
                    <span className="font-medium text-foreground">
                      {ticket.assignedById.name}
                    </span>
                  </p>
                )}
                {!ticket.assigneeId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={propSaving}
                    onClick={handleClaimTicket}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Claim Unassigned Ticket
                  </Button>
                )}
              </div>

              {propMessage && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">{propMessage}</p>
              )}
            </CardContent>
          </Card>

          {/* Assignment Request Card (Only ticket holder can request assignment) */}
          <Card>
            <CardHeader>
              <CardTitle>Request Assignment</CardTitle>
              <CardDescription>
                Only the assigned agent can request a handoff with an attached note.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {assignError && !pendingReq && (
                <Alert variant="destructive">
                  <AlertDescription>{assignError}</AlertDescription>
                </Alert>
              )}
              {assignSuccess && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">{assignSuccess}</p>
              )}

              {!isTicketOwner ? (
                <p className="text-xs text-muted-foreground">
                  Only {ticket.assigneeId?.name || 'the current assignee'} can assign this ticket.
                </p>
              ) : ticket.status === 'closed' ? (
                <p className="text-xs text-muted-foreground">
                  Closed tickets cannot be reassigned.
                </p>
              ) : pendingReq ? (
                <p className="text-xs text-muted-foreground">
                  A request to{' '}
                  <span className="font-medium text-foreground">
                    {pendingReq.toAgentId?.name}
                  </span>{' '}
                  is currently pending.
                </p>
              ) : transferableAgents.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No other active agents available to request assignment.
                </p>
              ) : (
                <form onSubmit={handleSendAssignmentRequest} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="req-agent">Target Agent *</Label>
                    <Select
                      id="req-agent"
                      required
                      value={targetAgentId}
                      onChange={(e) => setTargetAgentId(e.target.value)}
                    >
                      <option value="">Select agent...</option>
                      {transferableAgents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.name} ({ag.role})
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="req-note">Handoff Note *</Label>
                    <Textarea
                      id="req-note"
                      required
                      minLength={2}
                      rows={3}
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      placeholder="Explain why you are assigning this ticket..."
                    />
                  </div>

                  <Button type="submit" size="sm" disabled={assignSaving} className="w-full">
                    <Send className="h-3.5 w-3.5" />
                    {assignSaving ? 'Sending Request...' : 'Send Assignment Request'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Edit Issue & Review Links (Only ticket holder) */}
          <Card>
            <CardHeader>
              <CardTitle>Update Issue & Reviews</CardTitle>
              <CardDescription>
                Issue fields are required to resolve; review links are optional.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveIssueAndReviews} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-cat">Category *</Label>
                  <Select
                    id="edit-cat"
                    disabled={!isTicketOwner || propSaving}
                    value={editCategoryId}
                    onChange={(e) => {
                      setEditCategoryId(e.target.value);
                      setEditSubCategory('');
                    }}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-subcat">Sub-category *</Label>
                  <Select
                    id="edit-subcat"
                    disabled={!isTicketOwner || propSaving || !editCategoryId || subCategoryOptions.length === 0}
                    value={editSubCategory}
                    onChange={(e) => setEditSubCategory(e.target.value)}
                  >
                    <option value="">Select sub-category</option>
                    {subCategoryOptions.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-rca">RCA (Notes) *</Label>
                  <Textarea
                    id="edit-rca"
                    rows={3}
                    disabled={!isTicketOwner || propSaving}
                    value={editRca}
                    onChange={(e) => setEditRca(e.target.value)}
                    placeholder="Root cause analysis notes..."
                  />
                </div>

                <Separator />

                <div className="space-y-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Review Links (Optional)
                  </p>
                  {REVIEW_PLATFORMS.map(({ key, label }) => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={`edit-review-${key}`} className="text-xs">
                        {label}
                      </Label>
                      <Input
                        id={`edit-review-${key}`}
                        type="url"
                        disabled={!isTicketOwner || propSaving}
                        value={editReviews[key]}
                        onChange={(e) =>
                          setEditReviews((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder="https://..."
                      />
                    </div>
                  ))}
                </div>

                <Button
                  type="submit"
                  size="sm"
                  disabled={!isTicketOwner || propSaving}
                  className="w-full"
                >
                  {propSaving ? 'Saving...' : 'Save Issue & Reviews'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity Log</CardTitle>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-xs text-muted-foreground">No property changes logged yet.</p>
              ) : (
                <ul className="space-y-3">
                  {events.map((ev) => (
                    <li key={ev.id} className="border-l-2 pl-3 text-xs">
                      <p className="font-medium">{EVENT_LABELS[ev.action] || ev.action}</p>
                      {(ev.oldValue || ev.newValue) && (
                        <p className="text-muted-foreground">
                          {ev.oldValue || 'none'} &rarr; {ev.newValue || 'none'}
                        </p>
                      )}
                      {ev.note && (
                        <p className="mt-0.5 italic text-muted-foreground">&ldquo;{ev.note}&rdquo;</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {ev.actorId?.name || 'System'} • {new Date(ev.createdAt).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
