import { ArrowLeft, ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createTicket, fetchCategories, fetchClients } from '../api/tickets.js';
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert.jsx';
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
import { Textarea } from '../components/ui/textarea.jsx';

const ANONYMOUS_VALUE = '__anonymous__';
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

export function NewTicketPage() {
  const navigate = useNavigate();

  const [clients, setClients] = useState([]);
  const [categories, setCategories] = useState([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);

  // Ticket core
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState('medium');
  const [description, setDescription] = useState('');

  // Mandatory Customer Details
  const [customerName, setCustomerName] = useState('');
  const [customerNumber, setCustomerNumber] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [clientSelection, setClientSelection] = useState('');

  // Issue Section (optional on create, mandatory to resolve)
  const [categoryId, setCategoryId] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [rca, setRca] = useState('');

  // Optional Attach Images
  const [images, setImages] = useState([]);
  const [imageError, setImageError] = useState('');

  // Optional Review Links
  const [reviews, setReviews] = useState({
    g2: '',
    capterra: '',
    google: '',
    social: '',
  });

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([fetchClients(), fetchCategories()])
      .then(([clientsRes, categoriesRes]) => {
        if (!active) return;
        setClients(clientsRes.clients || []);
        setCategories(categoriesRes.categories || []);
      })
      .catch(() => {
        // Non-blocking: agent can still select Anonymous or retry
      })
      .finally(() => {
        if (active) setLookupsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedCategory = categories.find((c) => c.id === categoryId) || null;
  const subCategoryOptions = selectedCategory?.subCategories || [];

  async function handleImageFiles(e) {
    setImageError('');
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (images.length + files.length > MAX_IMAGES) {
      setImageError(`You can attach up to ${MAX_IMAGES} images per ticket.`);
      return;
    }

    const nextImages = [];
    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setImageError(`${file.name}: only PNG, JPEG, WEBP, or GIF images are allowed.`);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setImageError(`${file.name}: image must be 2 MB or smaller.`);
        return;
      }
      const dataUrl = await readFileAsDataUrl(file);
      nextImages.push({
        name: file.name,
        mimeType: file.type,
        size: file.size,
        dataUrl,
      });
    }

    setImages((prev) => [...prev, ...nextImages]);
  }

  function removeImage(index) {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setFieldErrors([]);
    setSubmitting(true);

    const isAnonymousClient = clientSelection === ANONYMOUS_VALUE;

    try {
      const payload = {
        subject,
        description,
        priority,
        customerDetails: {
          name: customerName,
          number: customerNumber,
          email: customerEmail,
          isAnonymousClient,
          clientId: isAnonymousClient ? null : clientSelection || null,
        },
        categoryId: categoryId || null,
        subCategory,
        rca,
        images,
        reviews,
      };

      const data = await createTicket(payload);
      navigate(`/tickets/${data.ticket.id}`);
    } catch (err) {
      setError(err.message || 'Unable to create ticket.');
      if (Array.isArray(err.details)) {
        setFieldErrors(err.details);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tickets
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create Support Ticket</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Agents create tickets with mandatory customer details. The Issue section can be filled now
          or before resolving the ticket.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
          {fieldErrors.length > 0 && (
            <AlertDescription>
              <ul className="mt-1 list-disc pl-4">
                {fieldErrors.map((item, idx) => (
                  <li key={idx}>{item.message}</li>
                ))}
              </ul>
            </AlertDescription>
          )}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Customer Details (Mandatory to create) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Customer Details</CardTitle>
              <Badge variant="destructive">Required to create</Badge>
            </div>
            <CardDescription>
              Identify the customer and select their company client or Anonymous.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cust-name">Customer Name *</Label>
              <Input
                id="cust-name"
                required
                minLength={2}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Jane Doe"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cust-number">Phone Number *</Label>
              <Input
                id="cust-number"
                type="tel"
                required
                minLength={5}
                value={customerNumber}
                onChange={(e) => setCustomerNumber(e.target.value)}
                placeholder="+1 555 010 2030"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cust-email">Email Address *</Label>
              <Input
                id="cust-email"
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="jane@company.com"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cust-client">Client *</Label>
              <Select
                id="cust-client"
                required
                value={clientSelection}
                onChange={(e) => setClientSelection(e.target.value)}
                disabled={lookupsLoading}
              >
                <option value="" disabled>
                  {lookupsLoading ? 'Loading clients...' : 'Select a client'}
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value={ANONYMOUS_VALUE}>Anonymous</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Ticket Overview */}
        <Card>
          <CardHeader>
            <CardTitle>Ticket Details</CardTitle>
            <CardDescription>Provide a summary and description of the request.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="subject">Subject *</Label>
                <Input
                  id="subject"
                  required
                  minLength={3}
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the ticket"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="priority">Priority *</Label>
                <Select
                  id="priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="low">Low (24h SLA)</option>
                  <option value="medium">Medium (8h SLA)</option>
                  <option value="high">High (4h SLA)</option>
                  <option value="urgent">Urgent (1h SLA)</option>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <Textarea
                id="description"
                required
                minLength={5}
                maxLength={10000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the customer's issue, steps to reproduce, and context..."
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Issue Section (Mandatory to resolve) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Issue</CardTitle>
              <Badge variant="secondary">Required to resolve</Badge>
            </div>
            <CardDescription>
              Categorize the issue and document the Root Cause Analysis (RCA). Required before
              marking the ticket as resolved or closed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="issue-category">Category</Label>
                <Select
                  id="issue-category"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSubCategory('');
                  }}
                >
                  <option value="">Select category (optional now)</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="issue-subcategory">Sub-category</Label>
                <Select
                  id="issue-subcategory"
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  disabled={!categoryId || subCategoryOptions.length === 0}
                >
                  <option value="">
                    {!categoryId
                      ? 'Select a category first'
                      : subCategoryOptions.length === 0
                        ? 'No sub-categories'
                        : 'Select sub-category'}
                  </option>
                  {subCategoryOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="issue-rca">RCA (Root Cause Analysis Notes)</Label>
              <Textarea
                id="issue-rca"
                rows={4}
                maxLength={5000}
                value={rca}
                onChange={(e) => setRca(e.target.value)}
                placeholder="Write root cause notes, investigation findings, and resolution steps..."
              />
            </div>
          </CardContent>
        </Card>

        {/* 3. Attach Images Section (Optional) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Attach Images</CardTitle>
              <Badge variant="outline">Optional</Badge>
            </div>
            <CardDescription>
              Attach screenshots or supporting images (PNG, JPEG, WEBP, GIF — max 2 MB each, up to 5).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {imageError && (
              <Alert variant="destructive">
                <AlertDescription>{imageError}</AlertDescription>
              </Alert>
            )}

            <div>
              <Label
                htmlFor="ticket-images"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <ImagePlus className="h-4 w-4" />
                Select Images
              </Label>
              <input
                id="ticket-images"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                onChange={handleImageFiles}
                className="sr-only"
              />
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((img, idx) => (
                  <div
                    key={`${img.name}-${idx}`}
                    className="group relative overflow-hidden rounded-lg border bg-muted/30 p-2"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="h-28 w-full rounded object-cover"
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">{img.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-rose-600 hover:text-rose-700"
                        onClick={() => removeImage(idx)}
                        aria-label={`Remove ${img.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Review Section (Optional to resolve) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Review Links</CardTitle>
              <Badge variant="outline">Optional to resolve</Badge>
            </div>
            <CardDescription>
              Add links to customer reviews across external platforms if available.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="review-g2">G2</Label>
              <Input
                id="review-g2"
                type="url"
                value={reviews.g2}
                onChange={(e) => setReviews((r) => ({ ...r, g2: e.target.value }))}
                placeholder="https://www.g2.com/products/..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="review-capterra">Capterra</Label>
              <Input
                id="review-capterra"
                type="url"
                value={reviews.capterra}
                onChange={(e) => setReviews((r) => ({ ...r, capterra: e.target.value }))}
                placeholder="https://www.capterra.com/p/..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="review-google">Google</Label>
              <Input
                id="review-google"
                type="url"
                value={reviews.google}
                onChange={(e) => setReviews((r) => ({ ...r, google: e.target.value }))}
                placeholder="https://g.co/kgs/..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="review-social">Social</Label>
              <Input
                id="review-social"
                type="url"
                value={reviews.social}
                onChange={(e) => setReviews((r) => ({ ...r, social: e.target.value }))}
                placeholder="https://x.com/... or https://linkedin.com/..."
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" asChild>
            <Link to="/tickets">Cancel</Link>
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Creating Ticket...' : 'Create Ticket'}
          </Button>
        </div>
      </form>
    </div>
  );
}
