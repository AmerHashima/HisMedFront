import { AfterViewInit, Component, computed, ElementRef, inject, input, Optional, output, Renderer2, Self, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NgControl } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { CommonModule } from '@angular/common';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';

/**
 * The app's one shared dropdown (wraps ng-select). Searchable by default and works with
 * formControlName / ngModel, or standalone through (change).
 */
@Component({
  selector: 'spk-ng-select',
  standalone: true,
  imports: [NgSelectModule, FormsModule, CommonModule, TranslatePipe],
  templateUrl: './spk-ng-select.component.html',
  styleUrl: './spk-ng-select.component.scss',
})
export class SpkNgSelectComponent<T = any> implements ControlValueAccessor, AfterViewInit {
  // ────────────────────────────────────────────────
  // Signal Inputs
  // ────────────────────────────────────────────────
  label = input<string>('');
  options = input<T[]>([]);
  id = input<string>('');
  mainClass = input<string>('');
  selectClass = input<string>('');
  maxSelectedItems = input<number | undefined>(undefined);
  disabled = input<boolean>(false);
  clearable = input<boolean>(true);
  multiple = input<boolean>(false);
  multi = input<boolean>(false, { alias: 'multi' });
  addTag = input<boolean | ((term: string) => any)>(false);
  searchable = input<boolean>(true);
  hideSelected = input<boolean>(true);
  closeOnSelect = input<boolean>(true);
  placeholder = input<string>('Select...');
  notFoundText = input<string>('No items found');
  loading = input<boolean>(false);
  additionalProperties = input<Record<string, any>>({});
  bindLabel = input<string>('label');
  bindValue = input<string>('value');
  /** Property (or function) to group options by, e.g. groupBy="specialty". */
  groupBy = input<string | ((item: T) => any) | undefined>(undefined);
  /** When grouping, allow picking a whole group. */
  selectableGroup = input<boolean>(false);
  appendTo = input<string>('body');
  /** Virtual scrolling kicks in automatically above this many options. */
  virtualScrollThreshold = input<number>(150);

  // ────────────────────────────────────────────────
  // Outputs
  // ────────────────────────────────────────────────
  private readonly i18n = inject(I18nService);

  /** Lookups carry both names: `valueNameEn` / `valueNameAr`, `nameEn` / `nameAr`. */
  localizedBindLabel = computed(() =>
    this.i18n.isAr() ? this.bindLabel().replace(/En$/, 'Ar') : this.bindLabel()
  );

  /** Options whose label is guaranteed to exist in the current language (the bound value is never touched). */
  localizedOptions = computed<any[]>(() => {
    const options: any[] = this.options() ?? [];
    if (!this.i18n.isAr()) return options;
    const source = this.bindLabel();
    const target = this.localizedBindLabel();
    if (target === source && source === this.bindValue()) return options;
    return options.map(option => {
      if (option === null || typeof option !== 'object' || (target !== source && option[target])) return option;
      const label = option[source];
      return typeof label === 'string' ? { ...option, [target]: this.i18n.t(label) } : option;
    });
  });

  change = output<any>();
  selectedChange = output<any>();

  // ────────────────────────────────────────────────
  // State
  // ────────────────────────────────────────────────
  value: any = null;
  private disabledByForm = signal(false);
  isDisabled = computed(() => this.disabled() || this.disabledByForm());
  useVirtualScroll = computed(() => (this.options()?.length ?? 0) > this.virtualScrollThreshold());

  onChange: (value: any) => void = () => { };
  onTouched: () => void = () => { };

  constructor(
    private renderer: Renderer2,
    private el: ElementRef,
    @Optional() @Self() public ngControl: NgControl
  ) {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
  }

  // ────────────────────────────────────────────────
  // ControlValueAccessor
  // ────────────────────────────────────────────────
  writeValue(value: any): void {
    this.value = value;
  }

  registerOnChange(fn: (value: any) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabledByForm.set(isDisabled);
  }

  // ────────────────────────────────────────────────
  // Change handler (called from template)
  // ────────────────────────────────────────────────
  handleSelectionChange(selected: any): void {
    this.value = selected;
    this.onChange(selected);
    this.onTouched();
    this.change.emit(selected);
    this.selectedChange.emit(selected);
  }

  // ────────────────────────────────────────────────
  // Additional properties
  // ────────────────────────────────────────────────
  ngAfterViewInit() {
    this.applyAdditionalProperties();
  }

  private applyAdditionalProperties() {
    const selectElement = this.el.nativeElement.querySelector('ng-select');
    if (!selectElement || !this.additionalProperties()) return;

    Object.entries(this.additionalProperties()).forEach(([prop, value]) => {
      if (this.isValidAttributeName(prop)) {
        this.renderer.setAttribute(selectElement, prop, String(value));
      }
    });
  }

  private isValidAttributeName(name: string): boolean {
    const invalid = [' ', '|', ':', '/', '\\', ';', ','];
    return !invalid.some(char => name.includes(char));
  }

  // ────────────────────────────────────────────────
  // Validation messages
  // ────────────────────────────────────────────────
  get control() {
    return this.ngControl?.control;
  }

  get showErrors(): boolean {
    return !!this.control && this.control.touched && this.control.invalid;
  }

  get errorMessages(): string[] {
    if (!this.control?.errors) return [];
    return Object.keys(this.control.errors).map(key => this.getFriendlyError(key));
  }

  private getFriendlyError(key: string): string {
    switch (key) {
      case 'required':
        return 'Selection is required';
      case 'duplicateDay':
        return 'This day is already scheduled for the doctor';
      case 'invalidTimeRange':
        return 'End time must be after start time';
      case 'invalidPeriod':
        return 'Cannot cross AM/PM in same schedule';
      default:
        return 'Invalid selection';
    }
  }
}
