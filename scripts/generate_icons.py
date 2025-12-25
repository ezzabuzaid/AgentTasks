#!/usr/bin/env python3
"""Generate extension icons with Claude's design language."""

from PIL import Image, ImageDraw
import os

# Claude's orange/terracotta color
CLAUDE_COLOR = (218, 119, 86)  # #da7756
WHITE = (255, 255, 255)

def create_icon(size):
    """Create a Claude-style icon at the specified size."""
    # Create image with transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Draw circular background
    padding = size // 8
    draw.ellipse(
        [padding, padding, size - padding, size - padding],
        fill=CLAUDE_COLOR
    )

    # Draw play/run triangle icon
    center_x = size // 2
    center_y = size // 2
    triangle_size = size // 3

    # Calculate triangle points (pointing right)
    points = [
        (center_x - triangle_size // 3, center_y - triangle_size // 2),  # Top left
        (center_x - triangle_size // 3, center_y + triangle_size // 2),  # Bottom left
        (center_x + triangle_size // 2, center_y),  # Right point
    ]

    draw.polygon(points, fill=WHITE)

    return img

def main():
    # Get the icons directory
    script_dir = os.path.dirname(os.path.abspath(__file__))
    icons_dir = os.path.join(os.path.dirname(script_dir), 'icons')
    os.makedirs(icons_dir, exist_ok=True)

    # Generate icons at different sizes
    sizes = [16, 32, 48, 128]

    for size in sizes:
        icon = create_icon(size)
        filepath = os.path.join(icons_dir, f'icon{size}.png')
        icon.save(filepath, 'PNG')
        print(f'Created {filepath}')

    print('Done! All icons generated.')

if __name__ == '__main__':
    main()
