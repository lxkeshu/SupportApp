import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  createAdminCategory,
  createAdminClient,
  deleteAdminCategory,
  fetchAdminCategories,
  fetchAdminClients,
  updateAdminCategory,
  updateAdminClient,
} from '../api/admin.js';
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

export function AdminConfigPage() {
  const [categories, setCategories] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatSubs, setNewCatSubs] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  // Add Sub-category per category
  const [subInputs, setSubInputs] = useState({});

  // New Client form
  const [newClientName, setNewClientName] = useState('');
  const [clientSaving, setClientSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const [catRes, clientRes] = await Promise.all([
        fetchAdminCategories(),
        fetchAdminClients(),
      ]);
      setCategories(catRes.categories || []);
      setClients(clientRes.clients || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([fetchAdminCategories(), fetchAdminClients()])
      .then(([catRes, clientRes]) => {
        if (!active) return;
        setCategories(catRes.categories || []);
        setClients(clientRes.clients || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load configuration.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleCreateCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatSaving(true);
    setError('');
    try {
      const subCategories = newCatSubs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await createAdminCategory({ name: newCatName.trim(), subCategories });
      setNewCatName('');
      setNewCatSubs('');
      await loadConfig();
    } catch (err) {
      setError(err.message || 'Failed to create category.');
    } finally {
      setCatSaving(false);
    }
  }

  async function handleAddSubCategory(cat) {
    const val = (subInputs[cat.id] || '').trim();
    if (!val) return;
    setError('');
    try {
      await updateAdminCategory(cat.id, {
        subCategories: [...(cat.subCategories || []), val],
      });
      setSubInputs((prev) => ({ ...prev, [cat.id]: '' }));
      await loadConfig();
    } catch (err) {
      setError(err.message || 'Failed to add sub-category.');
    }
  }

  async function handleRemoveSubCategory(cat, subToRemove) {
    setError('');
    try {
      await updateAdminCategory(cat.id, {
        subCategories: (cat.subCategories || []).filter((s) => s !== subToRemove),
      });
      await loadConfig();
    } catch (err) {
      setError(err.message || 'Failed to remove sub-category.');
    }
  }

  async function handleDeleteCategory(id) {
    setError('');
    try {
      await deleteAdminCategory(id);
      await loadConfig();
    } catch (err) {
      setError(err.message || 'Failed to delete category.');
    }
  }

  async function handleCreateClient(e) {
    e.preventDefault();
    if (!newClientName.trim()) return;
    setClientSaving(true);
    setError('');
    try {
      await createAdminClient({ name: newClientName.trim() });
      setNewClientName('');
      await loadConfig();
    } catch (err) {
      setError(err.message || 'Failed to create client.');
    } finally {
      setClientSaving(false);
    }
  }

  async function handleToggleClient(client) {
    setError('');
    try {
      await updateAdminClient(client.id, { isActive: !client.isActive });
      await loadConfig();
    } catch (err) {
      setError(err.message || 'Failed to update client.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configuration</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage issue categories, sub-categories, and company clients available on tickets.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Categories & Sub-categories */}
        <Card>
          <CardHeader>
            <CardTitle>Categories & Sub-categories</CardTitle>
            <CardDescription>
              Used in the Issue section when creating or resolving tickets.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleCreateCategory} className="space-y-3 rounded-lg border p-4">
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">Category Name *</Label>
                <Input
                  id="cat-name"
                  required
                  minLength={2}
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Technical Support"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-subs">Sub-categories (comma-separated)</Label>
                <Input
                  id="cat-subs"
                  value={newCatSubs}
                  onChange={(e) => setNewCatSubs(e.target.value)}
                  placeholder="e.g. Bug / Error, Performance, API"
                />
              </div>
              <Button type="submit" size="sm" disabled={catSaving}>
                <Plus className="h-4 w-4" />
                {catSaving ? 'Adding...' : 'Add Category'}
              </Button>
            </form>

            {loading ? (
              <p className="text-sm text-muted-foreground">Loading categories...</p>
            ) : categories.length === 0 ? (
              <p className="text-sm text-muted-foreground">No categories configured yet.</p>
            ) : (
              <div className="space-y-3">
                {categories.map((cat) => (
                  <div key={cat.id} className="space-y-3 rounded-lg border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold">{cat.name}</h3>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-600 hover:text-rose-700"
                        onClick={() => handleDeleteCategory(cat.id)}
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(cat.subCategories || []).length === 0 ? (
                        <span className="text-xs text-muted-foreground">No sub-categories</span>
                      ) : (
                        cat.subCategories.map((sub) => (
                          <Badge key={sub} variant="secondary" className="gap-1.5 pr-1.5">
                            <span>{sub}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSubCategory(cat, sub)}
                              className="rounded-full px-1 text-muted-foreground hover:text-foreground"
                              aria-label={`Remove ${sub}`}
                            >
                              ×
                            </button>
                          </Badge>
                        ))
                      )}
                    </div>

                    <div className="flex gap-2">
                      <Input
                        value={subInputs[cat.id] || ''}
                        onChange={(e) =>
                          setSubInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                        placeholder="Add sub-category..."
                        className="h-8 text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddSubCategory(cat)}
                      >
                        Add
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Company Clients */}
        <Card>
          <CardHeader>
            <CardTitle>Company Clients</CardTitle>
            <CardDescription>
              Clients appear in the Customer Details dropdown when agents create tickets.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleCreateClient} className="flex gap-2">
              <Input
                required
                minLength={2}
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="New client company name..."
                aria-label="New client name"
              />
              <Button type="submit" disabled={clientSaving}>
                <Plus className="h-4 w-4" />
                {clientSaving ? 'Adding...' : 'Add Client'}
              </Button>
            </form>

            {loading ? (
              <p className="text-sm text-muted-foreground">Loading clients...</p>
            ) : clients.length === 0 ? (
              <p className="text-sm text-muted-foreground">No clients configured yet.</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {clients.map((client) => (
                  <li
                    key={client.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium">{client.name}</span>
                      <Badge variant={client.isActive ? 'secondary' : 'outline'}>
                        {client.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleClient(client)}
                    >
                      {client.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
