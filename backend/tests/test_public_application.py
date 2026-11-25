"""Tests for public application creation validation, phone mask, and comments."""

import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def test_public_application_empty_first_name_returns_400(api_client: APIClient) -> None:
    """Submitting an empty string for first_name returns 400."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "",
            "phone": "+79999999999",
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "first_name" in resp.json()


def test_public_application_whitespace_first_name_returns_400(api_client: APIClient) -> None:
    """Submitting whitespace-only first_name returns 400."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "   ",
            "phone": "+79999999999",
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "first_name" in resp.json()


def test_public_application_missing_phone_returns_400(api_client: APIClient) -> None:
    """Submitting a public application without phone returns 400."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "Иван",
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "phone" in resp.json()


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_public_application_phone_mask_validation(
    api_client: APIClient,
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "Иван",
            "phone": phone,
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == expected_status


def test_public_application_without_comment_returns_201(api_client: APIClient) -> None:
    """Submitting a public application without client_description succeeds with 201."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "Иван",
            "phone": "+79999999991",
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == 201


def test_public_application_whitespace_comment_returns_201(api_client: APIClient) -> None:
    """Submitting whitespace-only client_description succeeds with 201."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "Иван",
            "phone": "+79999999992",
            "client_description": "   ",
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == 201


def test_public_application_gibberish_comment_returns_201(api_client: APIClient) -> None:
    """Submitting arbitrary letters in client_description succeeds with 201."""
    resp = api_client.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "Иван",
            "phone": "+79999999993",
            "client_description": "абвгд еёжз фывапролдж",
            "consent_accepted": True,
        },
        format="json",
    )
    assert resp.status_code == 201
