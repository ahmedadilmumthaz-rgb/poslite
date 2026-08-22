// BoliFlow POS — Categories Management (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliInput } from '../../src/ui/input.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';

export function renderCategoriesComponent(container) {
  const categories = store.categories;

  const categoryCardsHtml = categories.map(category => {
    const productCount = store.products.filter(p => p.categoryId === category.id).length;
    const iconMap = {
      Signature: '✨', Croissant: '🥐', Waffle: '🧇', Coffee: '☕', 'Ice Cream': '🍨', Drinks: '🍹'
    };
    const icon = iconMap[category.name] || '🏷️';

    return `
      <div class="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
        <div class="flex items-center gap-4">
          <div class="w-14 h-14 rounded-2xl ${category.badgeColor || 'bg-orange-100 text-orange-600'} flex items-center justify-center text-2xl font-bold">
            ${icon}
          </div>
          <div>
            <h3 class="font-bold text-slate-900 text-base">${category.name}</h3>
            <p class="text-xs text-slate-400 mt-0.5">${productCount} active item(s)</p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button data-edit-cat-id="${category.id}" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition">Edit</button>
          ${category.id !== 'cat-all' ? `
            <button data-delete-cat-id="${category.id}" class="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-600 hover:bg-red-100 transition">Delete</button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Categories</h1>
          <p class="text-slate-400 text-sm mt-0.5">Organize product catalog into tabs and sections</p>
        </div>
        ${BoliButton({ id: 'add-category-btn', label: 'Add Category', variant: 'primary', icon: '+' })}
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        ${categoryCardsHtml}
      </div>
    </div>
  `;

  document.getElementById('add-category-btn')?.addEventListener('click', () => {
    openCategoryModal();
  });

  container.querySelectorAll('[data-edit-cat-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const catId = btn.getAttribute('data-edit-cat-id');
      const cat = store.categories.find(c => c.id === catId);
      if (cat) openCategoryModal(cat);
    });
  });

  container.querySelectorAll('[data-delete-cat-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const catId = btn.getAttribute('data-delete-cat-id');
      if (confirm('Delete this category?')) {
        store.deleteCategory(catId);
        bus.emit(EVENTS.PRODUCT_UPDATED, { type: 'category' });
        renderCategoriesComponent(container);
      }
    });
  });
}

function openCategoryModal(categoryToEdit = null) {
  const isEditing = !!categoryToEdit;

  const EMOJI_OPTIONS = ['☕', '🧁', '🥐', '🥪', '🍰', '🍕', '🍔', '🥗', '🍜', '🥤', '🍺', '🍷', '🍰', '🎂', '🍩', '🍪', '🍫', '🍬', '🍭', '🍮'];
  const COLOR_OPTIONS = [
    { value: 'orange', label: 'Orange', class: 'bg-orange-500' },
    { value: 'blue', label: 'Blue', class: 'bg-blue-500' },
    { value: 'green', label: 'Green', class: 'bg-green-500' },
    { value: 'purple', label: 'Purple', class: 'bg-purple-500' },
    { value: 'pink', label: 'Pink', class: 'bg-pink-500' },
    { value: 'yellow', label: 'Yellow', class: 'bg-yellow-500' },
    { value: 'red', label: 'Red', class: 'bg-red-500' },
    { value: 'slate', label: 'Slate', class: 'bg-slate-500' },
  ];

  const currentIcon = categoryToEdit?.icon || '☕';
  const currentColor = categoryToEdit?.badgeColor || 'orange';

  const content = `
    <div class="space-y-4">
      ${BoliInput({ id: 'cat-name-input', label: 'Category Name', placeholder: 'e.g. Desserts', value: categoryToEdit?.name || '', required: true })}
      
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Icon</label>
        <div class="grid grid-cols-5 sm:grid-cols-10 gap-1">
          ${EMOJI_OPTIONS.map(e => `
            <button type="button" data-emoji="${e}" class="emoji-btn w-8 h-8 rounded-lg flex items-center justify-center text-lg hover:bg-slate-100 transition ${e === currentIcon ? 'bg-orange-100 ring-2 ring-orange-500' : ''}">${e}</button>
          `).join('')}
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Badge Color</label>
        <div class="flex gap-2">
          ${COLOR_OPTIONS.map(c => `
            <button type="button" data-color="${c.value}" class="color-btn w-8 h-8 rounded-full ${c.class} transition ${c.value === currentColor ? 'ring-2 ring-offset-2 ring-slate-900' : ''}" title="${c.label}"></button>
          `).join('')}
        </div>
      </div>

      ${BoliInput({ id: 'cat-sort-input', label: 'Sort Order', type: 'number', placeholder: '0', value: categoryToEdit?.sortOrder || '0' })}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-cat-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'submit-cat-modal', label: isEditing ? 'Save Changes' : 'Create Category', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'category-modal',
    title: isEditing ? 'Edit Category' : 'Add Category',
    content,
    footer,
    size: 'sm'
  });

  setTimeout(() => {
    let selectedIcon = currentIcon;
    let selectedColor = currentColor;

    document.querySelectorAll('.emoji-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedIcon = btn.getAttribute('data-emoji');
        document.querySelectorAll('.emoji-btn').forEach(el => el.classList.remove('bg-orange-100', 'ring-2', 'ring-orange-500'));
        btn.classList.add('bg-orange-100', 'ring-2', 'ring-orange-500');
      });
    });

    document.querySelectorAll('.color-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedColor = btn.getAttribute('data-color');
        document.querySelectorAll('.color-btn').forEach(el => el.classList.remove('ring-2', 'ring-offset-2', 'ring-slate-900'));
        btn.classList.add('ring-2', 'ring-offset-2', 'ring-slate-900');
      });
    });

    document.getElementById('cancel-cat-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('submit-cat-modal')?.addEventListener('click', () => {
      const name = document.getElementById('cat-name-input').value;
      const sortOrder = parseInt(document.getElementById('cat-sort-input').value) || 0;
      if (!name.trim()) return;

      if (isEditing) {
        store.updateCategory(categoryToEdit.id, { name, icon: selectedIcon, badgeColor: selectedColor, sortOrder });
      } else {
        store.addCategory({ name, icon: selectedIcon, badgeColor: selectedColor, sortOrder });
      }

      closeBoliModal();
      const mainContent = document.getElementById('main-content');
      if (mainContent) renderCategoriesComponent(mainContent);
    });
  }, 0);
}
