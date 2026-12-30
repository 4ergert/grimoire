import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';

import { RootPage } from './root-page';
import { Auth } from '../../core/services/auth';
import { LibraryBackend } from '../../core/library/library-backend';

describe('RootPage', () => {
  let component: RootPage;
  let fixture: ComponentFixture<RootPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RootPage],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal(null) } },
        { provide: LibraryBackend, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RootPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
